import os
import io
import time
import base64
import torch
import torch.nn as nn
from torchvision import models, transforms
from PIL import Image
from fastapi import FastAPI, File, UploadFile, HTTPException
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

app = FastAPI(title="N3uro - XAI ve Veritabanı API")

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
CONFIDENCE_THRESHOLD = 0.40  # %40 altı belirsiz/alakasız girdiler reddedilir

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
# GÖRÜNTÜ ÖN İŞLEME VE GEÇERLİLİK DOĞRULAMA (FR-1)
# ----------------------------------------------------

transform = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize(
        [0.485, 0.456, 0.406],
        [0.229, 0.224, 0.225]
    )
])


def validate_mri_image(file: UploadFile, image_bytes: bytes) -> Image.Image:
    """
    FR-1: İki aşamalı görüntü geçerlilik doğrulama (1. Aşama: Format, boyut ve piksel dağılımı)
    Beyin MR niteliği taşımayan veya bozuk görsellerde HTTP 400 fırlatır.
    """
    # 1. Dosya uzantısı ve MIME tipi kontrolü
    filename = (file.filename or "").lower()
    ext = os.path.splitext(filename)[1]
    if ext not in ALLOWED_EXTENSIONS or (file.content_type and file.content_type.lower() not in ALLOWED_CONTENT_TYPES):
        raise HTTPException(
            status_code=400,
            detail="Geçersiz dosya formatı! Lütfen yalnızca JPEG veya PNG formatında bir beyin MR görüntüsü yükleyin."
        )

    # 2. Görüntü bütünlüğü ve boyut kontrolü (OpenCV & PIL)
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

    # 3. Gri tonlama (Grayscale) kanal farkı ve kontrast analizi
    # Beyin MR görüntüleri gri tonlamalıdır; renkli fotoğraflarda (manzara, nesne vb.) B-G-R kanal farkı yüksektir.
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


# ----------------------------------------------------
# MR TAHMİN ENDPOINT
# ----------------------------------------------------

@app.post("/predict")
async def predict_mri(file: UploadFile = File(...)):
    start_time = time.perf_counter()  # NFR-1: Yanıt süresi ölçümü başlangıcı

    # 1. Görüntüyü oku ve 1. aşama geçerlilik kontrolünden geçir (FR-1)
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

    # 2. Aşama Geçerlilik Kontrolü: Güven skoru eşik değeri (Confidence Thresholding - FR-1)
    if guven < CONFIDENCE_THRESHOLD:
        raise HTTPException(
            status_code=400,
            detail=f"Görsel beyin MR görüntüsü olarak doğrulanamadı (Güven skoru eşik değerin altında: %{round(guven * 100, 1)})."
        )

    # 3. Grad-CAM ısı haritası
    heatmap = grad_cam.generate_heatmap(tensor_img, predicted_idx.item())
    img_cv2 = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
    gradcam_img = apply_gradcam_on_image(img_cv2, heatmap)

    # 4. Görseli Base64 formatına dönüştür
    success, buffer = cv2.imencode(".jpg", gradcam_img)
    if not success:
        raise RuntimeError("Grad-CAM görseli oluşturulamadı.")

    gradcam_base64 = base64.b64encode(buffer).decode("utf-8")
    gradcam_url = f"data:image/jpeg;base64,{gradcam_base64}"

    # 5. Supabase kayıt işlemi
    try:
        supabase.table("mr_analysis").insert({
            "dosya_adi": file.filename,
            "tahmin": tahmin_sonucu,
            "guven_orani": round(guven * 100, 2)
        }).execute()
    except Exception as e:
        print("Supabase Kayıt Hatası:", e)

    elapsed_ms = round((time.perf_counter() - start_time) * 1000, 2)

    print("\n========== TAHMİN SONUCU ==========")
    print("DOSYA:", file.filename)
    print("TAHMİN:", tahmin_sonucu)
    print("GÜVEN:", round(guven * 100, 2), "%")
    print("YANIT SÜRESİ (NFR-1):", elapsed_ms, "ms")
    print("===================================\n")

    # 6. Frontend'e cevap
    return {
        "tahmin": tahmin_sonucu,
        "guven_orani": guven,
        "gradcam_url": gradcam_url,
        "islem_suresi_ms": elapsed_ms
    }


# ----------------------------------------------------
# ANALİZ GEÇMİŞİ
# ----------------------------------------------------

@app.get("/history")
async def get_history():
    try:
        response = (
            supabase.table("mr_analysis")
            .select("*")
            .order("tarih", desc=True)
            .execute()
        )

        history_data = response.data
        for item in history_data:
            item["created_at"] = item.get("tarih")

        return history_data

    except Exception as e:
        print("Geçmiş kayıtları alınamadı:", e)
        return {"error": str(e)}


# ----------------------------------------------------
# SUNUCU
# ----------------------------------------------------

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8000)