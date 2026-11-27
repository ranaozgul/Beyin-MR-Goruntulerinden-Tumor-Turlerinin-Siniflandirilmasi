import os
import io
import time
import base64
from typing import Optional
import torch
import torch.nn as nn
from torchvision import models, transforms
from PIL import Image
from fastapi import FastAPI, File, Form, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import uvicorn
import numpy as np
import cv2

from xai import GradCAM, apply_gradcam_on_image
from supabase import create_client, Client

SUPABASE_URL = "https://yrhihxvsgzhlcwhtiipo.supabase.co"
SUPABASE_KEY = "sb_publishable_fR2bqYWSsyqjeR40jHFOgA_IeMH3H4a"
supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)
# ----------------------------------------------------

app = FastAPI(title="N3uro - Klinik Takip, XAI ve Veritabanı API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ----------------------------------------------------
# MODEL AYARLARI
# ----------------------------------------------------

CLASSES = ["Glioma", "Meningioma", "No Tumor", "Pituitary"]
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png"}
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/jpg"}
INVALID_IMAGE_THRESHOLD = 0.40   # FR-1: %40 altı MR dışı/geçersiz girdi reddi
LOW_CONFIDENCE_THRESHOLD = 0.70  # Hafta 8: %70 altı sınır durum (edge-case) uyarısı

MODEL_PATH = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    "model.pth"
)

model = models.resnet18(weights=None)
model.fc = nn.Linear(model.fc.in_features, len(CLASSES))

if not os.path.isfile(MODEL_PATH):
    raise FileNotFoundError(f"Model dosyası bulunamadı: {MODEL_PATH}")

state_dict = torch.load(MODEL_PATH, map_location=torch.device("cpu"))
model.load_state_dict(state_dict)
model.eval()

print("\n========== MODEL KONTROLÜ ==========")
print("MODEL PATH:", os.path.abspath(MODEL_PATH))
print("MODEL SIZE:", os.path.getsize(MODEL_PATH), "bytes")
print("MODEL LOADED:", True)
print("CLASSES:", CLASSES)
print("====================================\n")


# ----------------------------------------------------
# GRAD-CAM
# ----------------------------------------------------

target_layer = model.layer4[-1]
grad_cam = GradCAM(model, target_layer)


# ----------------------------------------------------
# GÖRÜNTÜ ÖN İŞLEME VE DOĞRULAMA FONKSİYONLARI
# ----------------------------------------------------

transform = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize(
        [0.485, 0.456, 0.406],
        [0.229, 0.224, 0.225]
    )
])


def validate_tc_kimlik(patient_id: str) -> str:
    """T.C. Kimlik Numarasının 11 haneli ve 0 ile başlamayan rakamlardan oluştuğunu doğrular."""
    clean_id = patient_id.strip() if patient_id else ""
    if not clean_id:
        raise HTTPException(
            status_code=400,
            detail="T.C. Kimlik Numarası zorunludur."
        )
    if len(clean_id) != 11 or not clean_id.isdigit() or clean_id.startswith("0"):
        raise HTTPException(
            status_code=400,
            detail="Geçersiz T.C. Kimlik Numarası! Lütfen 0 ile başlamayan 11 haneli rakam giriniz."
        )
    return clean_id


def validate_mri_image(file: UploadFile, image_bytes: bytes) -> Image.Image:
    filename = (file.filename or "").lower()
    ext = os.path.splitext(filename)[1]
    if ext not in ALLOWED_EXTENSIONS or (file.content_type and file.content_type.lower() not in ALLOWED_CONTENT_TYPES):
        raise HTTPException(
            status_code=400,
            detail="Geçersiz dosya formatı! Lütfen yalnızca JPEG veya PNG formatında bir beyin MR görüntüsü yükleyin."
        )

    np_arr = np.frombuffer(image_bytes, np.uint8)
    cv_img = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
    if cv_img is None or cv_img.size == 0:
        raise HTTPException(
            status_code=400,
            detail="Görüntü dosyası bozuk veya okunamıyor. Lütfen geçerli bir MR görseli seçin."
        )

    height, width = cv_img.shape[:2]
    if height < 64 or width < 64:
        raise HTTPException(
            status_code=400,
            detail="Görüntü çözünürlüğü analiz için çok düşük (en az 64x64 piksel olmalıdır)."
        )

    b, g, r = cv2.split(cv_img.astype(np.float32))
    color_diff = (np.mean(np.abs(r - g)) + np.mean(np.abs(r - b)) + np.mean(np.abs(g - b))) / 3.0
    gray_std = np.std(cv2.cvtColor(cv_img, cv2.COLOR_BGR2GRAY))

    if color_diff > 18.0:
        raise HTTPException(
            status_code=400,
            detail="Yüklenen görsel renkli bir fotoğraf gibi görünüyor. Lütfen yalnızca gri tonlamalı beyin MR görüntüsü yükleyin."
        )

    if gray_std < 10.0:
        raise HTTPException(
            status_code=400,
            detail="Görüntü çok düşük kontrasta sahip veya boş. Geçerli bir beyin MR kesiti yükleyin."
        )

    return Image.open(io.BytesIO(image_bytes)).convert("RGB")


def save_gradcam_persistent_url(buffer: np.ndarray, patient_id: str, filename: str) -> str:
    raw_bytes = buffer.tobytes()
    data_url = f"data:image/jpeg;base64,{base64.b64encode(buffer).decode('utf-8')}"
    try:
        storage_path = f"{patient_id}/{int(time.time())}_{filename}.jpg"
        supabase.storage.from_("gradcam").upload(
            path=storage_path,
            file=raw_bytes,
            file_options={"content-type": "image/jpeg"}
        )
        public_url = supabase.storage.from_("gradcam").get_public_url(storage_path)
        if public_url:
            return public_url
    except Exception:
        pass
    return data_url


def build_comparative_summary(first_scan: dict, second_scan: dict) -> dict:
    cls_1 = first_scan.get("tahmin", "Bilinmiyor")
    cls_2 = second_scan.get("tahmin", "Bilinmiyor")
    conf_1 = float(first_scan.get("guven_orani", 0.0))
    conf_2 = float(second_scan.get("guven_orani", 0.0))
    diff = round(conf_2 - conf_1, 2)

    if cls_1 == cls_2:
        if diff > 0:
            trend_text = (
                f"İki tarama arasında sınıf tutarlılığı korunmuştur ({cls_2}). "
                f"Model güven skoru %{conf_1:.2f} seviyesinden %{conf_2:.2f} seviyesine (+%{diff:.2f}) yükselmiştir."
            )
        elif diff < 0:
            trend_text = (
                f"İki tarama arasında sınıf tutarlılığı korunmuştur ({cls_2}), ancak model güven skoru "
                f"%{conf_1:.2f} seviyesinden %{conf_2:.2f} seviyesine (%{diff:.2f}) gerilemiştir."
            )
        else:
            trend_text = f"İki tarama arasında hem sınıf ({cls_2}) hem de güven skoru (%{conf_2:.2f}) sabit kalmıştır."
    else:
        trend_text = (
            f"Dikkat: İki tarihli tarama arasında sınıf değişimi gözlemlenmiştir ({cls_1} [%{conf_1:.2f}] -> "
            f"{cls_2} [%{conf_2:.2f}]). Radyolojik ve klinik uzman değerlendirmesi önerilir."
        )

    return {
        "onceki_tarih": first_scan.get("tarih"),
        "sonraki_tarih": second_scan.get("tarih"),
        "onceki_tahmin": cls_1,
        "sonraki_tahmin": cls_2,
        "onceki_guven": conf_1,
        "sonraki_guven": conf_2,
        "guven_farki": diff,
        "sinif_degisti_mi": cls_1 != cls_2,
        "ozet_metni": trend_text
    }


# ----------------------------------------------------
# MR TAHMİN ENDPOINT (T.C. KİMLİK NO + OPSİYONEL KLİNİK NOT)
# ----------------------------------------------------

@app.post("/predict")
async def predict_mri(
    file: UploadFile = File(...),
    patient_id: str = Form(...),
    patient_name: Optional[str] = Form(None),
    patient_age: Optional[str] = Form(None),
    patient_gender: Optional[str] = Form(None),
    clinical_note: Optional[str] = Form(None)
):
    start_time = time.perf_counter()

    # T.C. Kimlik No doğrulaması (zorunlu, 11 hane)
    clean_patient_id = validate_tc_kimlik(patient_id)

    parsed_age = None
    if patient_age and patient_age.strip().isdigit():
        parsed_age = int(patient_age.strip())

    clean_name = patient_name.strip() if (patient_name and patient_name.strip()) else None
    clean_gender = patient_gender.strip() if (patient_gender and patient_gender.strip()) else None
    clean_note = clinical_note.strip() if (clinical_note and clinical_note.strip()) else None

    # 1. Görüntü okuma ve FR-1 geçerlilik kontrolü
    image_bytes = await file.read()
    image = validate_mri_image(file, image_bytes)
    tensor_img = transform(image).unsqueeze(0)

    # 2. Model tahmini
    with torch.no_grad():
        outputs = model(tensor_img)
        probabilities = torch.nn.functional.softmax(outputs[0], dim=0)
        confidence, predicted_idx = torch.max(probabilities, 0)

    tahmin_sonucu = CLASSES[predicted_idx.item()]
    guven = float(confidence.item())

    if guven < INVALID_IMAGE_THRESHOLD:
        raise HTTPException(
            status_code=400,
            detail=f"Görsel beyin MR görüntüsü olarak doğrulanamadı (Güven skoru eşik değerin altında: %{round(guven * 100, 1)})."
        )

    # %70 altı sınır durum (edge-case) uyarı bayrağı
    low_confidence_warning = guven < LOW_CONFIDENCE_THRESHOLD
    warning_message = (
        "Düşük güven skoru (<%70): Sınır durum kesiti olabileceği için uzman hekim değerlendirmesi önerilir."
        if low_confidence_warning else None
    )

    # 3. Grad-CAM ısı haritası ve kalıcı URL
    heatmap = grad_cam.generate_heatmap(tensor_img, predicted_idx.item())
    img_cv2 = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
    gradcam_img = apply_gradcam_on_image(img_cv2, heatmap)

    success, buffer = cv2.imencode(".jpg", gradcam_img)
    if not success:
        raise RuntimeError("Grad-CAM görseli oluşturulamadı.")

    gradcam_url = save_gradcam_persistent_url(buffer, clean_patient_id, file.filename or "scan")

    # 4. Supabase hasta bazlı kayıt işlemi (clinical_note opsiyonel)
    record_payload = {
        "patient_id": clean_patient_id,
        "patient_name": clean_name,
        "patient_age": parsed_age,
        "patient_gender": clean_gender,
        "clinical_note": clean_note,
        "dosya_adi": file.filename,
        "tahmin": tahmin_sonucu,
        "guven_orani": round(guven * 100, 2),
        "gradcam_url": gradcam_url,
        "low_confidence_warning": low_confidence_warning
    }

    try:
        supabase.table("mr_analysis").insert(record_payload).execute()
    except Exception as e:
        print("Supabase Kayıt Hatası:", e)

    elapsed_ms = round((time.perf_counter() - start_time) * 1000, 2)

    print("\n========== HASTA MR ANALİZ SONUCU ==========")
    print("T.C. KİMLİK NO:", clean_patient_id)
    print("DOSYA:", file.filename)
    print("TAHMİN:", tahmin_sonucu)
    print("GÜVEN:", round(guven * 100, 2), "% | DÜŞÜK GÜVEN UYARISI:", low_confidence_warning)
    print("YANIT SÜRESİ (NFR-1):", elapsed_ms, "ms")
    print("============================================\n")

    return {
        "patient_id": clean_patient_id,
        "tahmin": tahmin_sonucu,
        "guven_orani": guven,
        "gradcam_url": gradcam_url,
        "low_confidence_warning": low_confidence_warning,
        "warning_message": warning_message,
        "islem_suresi_ms": elapsed_ms
    }


# ----------------------------------------------------
# HASTA BAZLI ANALİZ GEÇMİŞİ VE KARŞILAŞTIRMA
# ----------------------------------------------------

@app.get("/history/{patient_id}")
async def get_patient_history(patient_id: str):
    clean_id = validate_tc_kimlik(patient_id)

    try:
        response = (
            supabase.table("mr_analysis")
            .select("*")
            .eq("patient_id", clean_id)
            .order("tarih", desc=True)
            .execute()
        )
        history_data = response.data or []
        for item in history_data:
            item["created_at"] = item.get("tarih")
        return history_data
    except Exception as e:
        print("Hasta geçmiş kayıtları alınamadı:", e)
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/history")
async def get_history(patient_id: Optional[str] = None):
    try:
        query = supabase.table("mr_analysis").select("*")
        if patient_id and patient_id.strip():
            clean_id = validate_tc_kimlik(patient_id)
            query = query.eq("patient_id", clean_id)
        response = query.order("tarih", desc=True).execute()

        history_data = response.data or []
        for item in history_data:
            item["created_at"] = item.get("tarih")
        return history_data
    except HTTPException:
        raise
    except Exception as e:
        print("Geçmiş kayıtları alınamadı:", e)
        return {"error": str(e)}


@app.get("/compare/{patient_id}")
async def compare_patient_scans(patient_id: str, first_id: int, second_id: int):
    clean_id = validate_tc_kimlik(patient_id)
    try:
        res = (
            supabase.table("mr_analysis")
            .select("*")
            .eq("patient_id", clean_id)
            .in_("id", [first_id, second_id])
            .execute()
        )
        records = res.data or []
        if len(records) < 2:
            raise HTTPException(status_code=404, detail="Karşılaştırılacak iki kayıt ilgili hasta için bulunamadı.")

        records_sorted = sorted(records, key=lambda x: x.get("tarih") or "")
        summary = build_comparative_summary(records_sorted[0], records_sorted[1])
        return {
            "patient_id": clean_id,
            "first_scan": records_sorted[0],
            "second_scan": records_sorted[1],
            "comparison": summary
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ----------------------------------------------------
# SUNUCU
# ----------------------------------------------------

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8000)