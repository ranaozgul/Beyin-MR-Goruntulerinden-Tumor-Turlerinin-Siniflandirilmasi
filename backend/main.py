import os
import io
import time
import base64
from typing import Optional
import torch
import torch.nn as nn
from torchvision import models, transforms
from PIL import Image
from fastapi import FastAPI, File, Form, UploadFile, HTTPException, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import uvicorn
import numpy as np
import cv2

from xai import GradCAM, apply_gradcam_on_image
from supabase import create_client, Client

SUPABASE_URL = "https://yrhihxvsgzhlcwhtiipo.supabase.co"
SUPABASE_KEY = "sb_publishable_fR2bqYWSsyqjeR40jHFOgA_IeMH3H4a"
supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)
# ----------------------------------------------------

app = FastAPI(title="N3uro - Rol Bazlı Klinik Takip, XAI ve Veritabanı API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ----------------------------------------------------
# DOĞRULAMA YARDIMCILARI VE MODELLER (NFR-4)
# ----------------------------------------------------

def validate_tc_kimlik(patient_id: str) -> str:
    clean_id = patient_id.strip() if patient_id else ""
    if not clean_id:
        raise HTTPException(status_code=400, detail="T.C. Kimlik Numarası zorunludur.")
    if len(clean_id) != 11 or not clean_id.isdigit() or clean_id.startswith("0"):
        raise HTTPException(
            status_code=400,
            detail="Geçersiz T.C. Kimlik Numarası! Lütfen 0 ile başlamayan 11 haneli rakam giriniz."
        )
    return clean_id


class DoctorLoginRequest(BaseModel):
    username: Optional[str] = None
    email: Optional[str] = None
    tc_kimlik: Optional[str] = None
    password: str


class PatientRegisterRequest(BaseModel):
    tc_kimlik: str
    full_name: str
    age: Optional[int] = None
    gender: Optional[str] = None
    password: str


class PatientLoginRequest(BaseModel):
    tc_kimlik: str
    password: str


# ----------------------------------------------------
# YETKİLİ (HEKİM) VE HASTA GİRİŞ / KAYIT ENDPOINTLERİ
# ----------------------------------------------------

@app.post("/doctor/login")
@app.post("/login")
async def doctor_login(payload: DoctorLoginRequest):
    identifier = (payload.username or payload.email or payload.tc_kimlik or "").strip()
    if not identifier or not payload.password:
        raise HTTPException(status_code=400, detail="Kullanıcı bilgisi ve parola zorunludur.")

    try:
        res = (
            supabase.table("doctors")
            .select("*")
            .or_(f"username.eq.{identifier},email.eq.{identifier},tc_kimlik.eq.{identifier}")
            .execute()
        )
        records = res.data or []
        if not records or records[0].get("password") != payload.password:
            raise HTTPException(
                status_code=401,
                detail="Yetkili kaydı bulunamadı veya parola hatalı! Sadece sistemde kayıtlı hekimler giriş yapabilir."
            )

        doc = records[0]
        return {
            "status": "success",
            "role": "doctor",
            "username": doc.get("username"),
            "doctor_name": doc.get("doctor_name"),
            "department": doc.get("department")
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Yetkili giriş hatası: {str(e)}")


@app.post("/patient/register")
async def patient_register(payload: PatientRegisterRequest):
    clean_tc = validate_tc_kimlik(payload.tc_kimlik)
    clean_name = payload.full_name.strip()
    if not clean_name or len(payload.password.strip()) < 4:
        raise HTTPException(status_code=400, detail="Ad Soyad zorunludur ve parola en az 4 karakter olmalıdır.")

    try:
        existing = supabase.table("patients").select("id").eq("tc_kimlik", clean_tc).execute()
        if existing.data:
            raise HTTPException(status_code=409, detail="Bu T.C. Kimlik Numarası ile zaten kayıt oluşturulmuş.")

        insert_data = {
            "tc_kimlik": clean_tc,
            "full_name": clean_name,
            "age": payload.age,
            "gender": payload.gender.strip() if payload.gender else None,
            "password": payload.password.strip()
        }
        supabase.table("patients").insert(insert_data).execute()

        return {
            "status": "success",
            "role": "patient",
            "tc_kimlik": clean_tc,
            "full_name": clean_name,
            "message": "Hasta kaydı başarıyla oluşturuldu."
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Hasta kayıt hatası: {str(e)}")


@app.post("/patient/login")
async def patient_login(payload: PatientLoginRequest):
    clean_tc = validate_tc_kimlik(payload.tc_kimlik)
    try:
        res = supabase.table("patients").select("*").eq("tc_kimlik", clean_tc).execute()
        records = res.data or []
        if not records or records[0].get("password") != payload.password.strip():
            raise HTTPException(
                status_code=401,
                detail="T.C. Kimlik Numarası veya parola hatalı! Kaydınız yoksa lütfen önce hasta kaydı oluşturun."
            )

        patient = records[0]
        return {
            "status": "success",
            "role": "patient",
            "tc_kimlik": patient.get("tc_kimlik"),
            "full_name": patient.get("full_name"),
            "age": patient.get("age"),
            "gender": patient.get("gender")
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Hasta giriş hatası: {str(e)}")


# ----------------------------------------------------
# MODEL VE GRAD-CAM AYARLARI
# ----------------------------------------------------

CLASSES = ["Glioma", "Meningioma", "No Tumor", "Pituitary"]
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png"}
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/jpg"}
INVALID_IMAGE_THRESHOLD = 0.55   # FR-1: %55 altı MR dışı/geçersiz girdi reddi
LOW_CONFIDENCE_THRESHOLD = 0.70  # Hafta 8: %70 altı sınır durum (edge-case) uyarısı

MODEL_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "model.pth")

model = models.resnet18(weights=None)
model.fc = nn.Linear(model.fc.in_features, len(CLASSES))

if not os.path.isfile(MODEL_PATH):
    raise FileNotFoundError(f"Model dosyası bulunamadı: {MODEL_PATH}")

state_dict = torch.load(MODEL_PATH, map_location=torch.device("cpu"))
model.load_state_dict(state_dict)
model.eval()

target_layer = model.layer4[-1]
grad_cam = GradCAM(model, target_layer)

transform = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])
])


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

    # 1. En-boy oranı kontrolü
    aspect_ratio = width / float(height)
    if aspect_ratio < 0.60 or aspect_ratio > 1.65:
        raise HTTPException(
            status_code=400,
            detail="Görüntü boyut oranları standart beyin MR kesitiyle uyuşmuyor. Lütfen geçerli bir MR görüntüsü yükleyin."
        )

    # 2. Renk ve koyu tema arayüzlerdeki renkli yazı/etiket kontrolü
    b, g, r = cv2.split(cv_img.astype(np.float32))
    color_diff = (np.mean(np.abs(r - g)) + np.mean(np.abs(r - b)) + np.mean(np.abs(g - b))) / 3.0
    channel_spread = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)
    saturated_pixel_ratio = float(np.mean(channel_spread > 25.0))

    if color_diff > 18.0 or saturated_pixel_ratio > 0.004:
        raise HTTPException(
            status_code=400,
            detail="Yüklenen görsel renkli öğeler içeriyor. Lütfen yalnızca gri tonlamalı beyin MR görüntüsü yükleyin."
        )

    # 3. Kontrast ve üst köşe arka plan kontrolü
    gray_img = cv2.cvtColor(cv_img, cv2.COLOR_BGR2GRAY)
    gray_std = np.std(gray_img)
    if gray_std < 10.0:
        raise HTTPException(
            status_code=400,
            detail="Görüntü çok düşük kontrasta sahip veya boş. Geçerli bir beyin MR kesiti yükleyin."
        )

    ch, cw = max(10, height // 10), max(10, width // 10)
    top_corner_mean = float((np.mean(gray_img[:ch, :cw]) + np.mean(gray_img[:ch, -cw:])) / 2.0)
    if top_corner_mean > 65.0:
        raise HTTPException(
            status_code=400,
            detail="Yüklenen görsel geçerli bir beyin MR kesiti değil (arka plan yapısı MR formatıyla uyuşmuyor)."
        )

    # 4. Anatomik merkez doku ve üst köşe–merkez parlaklık farkı (koyu tema tablo/ekran görüntüsü reddi)
    center_crop = gray_img[height // 4 : 3 * height // 4, width // 4 : 3 * width // 4]
    center_mean = float(np.mean(center_crop))
    center_tissue_ratio = float(np.mean(center_crop > 20))
    midtone_ratio = float(np.mean((gray_img >= 25) & (gray_img <= 190)))

    if center_tissue_ratio < 0.45 or midtone_ratio < 0.20 or (center_mean - top_corner_mean) < 15.0:
        raise HTTPException(
            status_code=400,
            detail="Yüklenen görselde beyin dokusu yapısı tespit edilemedi. Lütfen ekran görüntüsü veya tablo yerine beyin MR kesiti yükleyin."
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
# MR TAHMİN ENDPOINT (SADECE YETKİLİ HEKİMLER ANALİZ YAPABİLİR)
# ----------------------------------------------------

@app.post("/predict")
async def predict_mri(
    file: UploadFile = File(...),
    patient_id: str = Form(...),
    patient_name: Optional[str] = Form(None),
    patient_age: Optional[str] = Form(None),
    patient_gender: Optional[str] = Form(None),
    clinical_note: Optional[str] = Form(None),
    doctor_name: Optional[str] = Form(None),
    role: Optional[str] = Form(None),
    x_user_role: Optional[str] = Header(None)
):
    effective_role = (role or x_user_role or "doctor").strip().lower()
    if effective_role == "patient":
        raise HTTPException(
            status_code=403,
            detail="Yetkisiz işlem: Hastalar yeni MR analizi başlatamaz. Yalnızca yetkili hekimler analiz yapabilir."
        )

    start_time = time.perf_counter()
    clean_patient_id = validate_tc_kimlik(patient_id)

    parsed_age = None
    if patient_age and patient_age.strip().isdigit():
        parsed_age = int(patient_age.strip())

    clean_name = patient_name.strip() if (patient_name and patient_name.strip()) else None
    clean_gender = patient_gender.strip() if (patient_gender and patient_gender.strip()) else None
    clean_note = clinical_note.strip() if (clinical_note and clinical_note.strip()) else None
    clean_doctor = doctor_name.strip() if (doctor_name and doctor_name.strip()) else "Dr. Rana Özgül"

    image_bytes = await file.read()
    image = validate_mri_image(file, image_bytes)
    tensor_img = transform(image).unsqueeze(0)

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

    low_confidence_warning = guven < LOW_CONFIDENCE_THRESHOLD
    warning_message = (
        "Düşük güven skoru (<%70): Sınır durum kesiti olabileceği için uzman hekim değerlendirmesi önerilir."
        if low_confidence_warning else None
    )

    heatmap = grad_cam.generate_heatmap(tensor_img, predicted_idx.item())
    img_cv2 = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
    gradcam_img = apply_gradcam_on_image(img_cv2, heatmap)

    success, buffer = cv2.imencode(".jpg", gradcam_img)
    if not success:
        raise RuntimeError("Grad-CAM görseli oluşturulamadı.")

    gradcam_url = save_gradcam_persistent_url(buffer, clean_patient_id, file.filename or "scan")

    record_payload = {
        "patient_id": clean_patient_id,
        "patient_name": clean_name,
        "patient_age": parsed_age,
        "patient_gender": clean_gender,
        "clinical_note": clean_note,
        "doctor_name": clean_doctor,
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

    return {
        "patient_id": clean_patient_id,
        "doctor_name": clean_doctor,
        "tahmin": tahmin_sonucu,
        "guven_orani": guven,
        "gradcam_url": gradcam_url,
        "low_confidence_warning": low_confidence_warning,
        "warning_message": warning_message,
        "islem_suresi_ms": elapsed_ms
    }


# ----------------------------------------------------
# HASTA BAZLI ANALİZ GEÇMİŞİ VE KARŞILAŞTIRMA (ROL KONTROLLÜ)
# ----------------------------------------------------

def verify_patient_access(target_tc: str, role: Optional[str], requester_tc: Optional[str]):
    if role and role.strip().lower() == "patient":
        if requester_tc and requester_tc.strip() != target_tc:
            raise HTTPException(
                status_code=403,
                detail="Yetkisiz erişim: Hastalar yalnızca kendi T.C. Kimlik Numaralarına ait analiz geçmişini görüntüleyebilir."
            )


@app.get("/history/{patient_id}")
async def get_patient_history(
    patient_id: str,
    role: Optional[str] = None,
    requester_tc: Optional[str] = None,
    x_user_role: Optional[str] = Header(None),
    x_user_tc: Optional[str] = Header(None)
):
    clean_id = validate_tc_kimlik(patient_id)
    verify_patient_access(clean_id, role or x_user_role, requester_tc or x_user_tc)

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
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/history")
async def get_history(
    patient_id: Optional[str] = None,
    role: Optional[str] = None,
    requester_tc: Optional[str] = None,
    x_user_role: Optional[str] = Header(None),
    x_user_tc: Optional[str] = Header(None)
):
    effective_role = (role or x_user_role or "").strip().lower()
    effective_tc = (requester_tc or x_user_tc or "").strip()

    try:
        query = supabase.table("mr_analysis").select("*")
        if effective_role == "patient":
            if not effective_tc:
                raise HTTPException(status_code=403, detail="Hasta oturum T.C. bilgisi doğrulanamadı.")
            clean_id = validate_tc_kimlik(effective_tc)
            query = query.eq("patient_id", clean_id)
        elif patient_id and patient_id.strip():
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
        return {"error": str(e)}


@app.get("/compare/{patient_id}")
async def compare_patient_scans(
    patient_id: str,
    first_id: int,
    second_id: int,
    role: Optional[str] = None,
    requester_tc: Optional[str] = None,
    x_user_role: Optional[str] = Header(None),
    x_user_tc: Optional[str] = Header(None)
):
    clean_id = validate_tc_kimlik(patient_id)
    verify_patient_access(clean_id, role or x_user_role, requester_tc or x_user_tc)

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


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8000)