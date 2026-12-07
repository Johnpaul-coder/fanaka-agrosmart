from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import func
from pydantic import BaseModel

from app.database import get_db
from app.models.user_model import User
from app.models.product_model import Product, Order
from app.models.payment_model import Payment
from app.models.scan_model import Scan
from app.models.hub_model import Hub

router = APIRouter()

def require_admin(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> User:
    if not authorization or not authorization.startswith("Bearer fanaka-token-"):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing or invalid admin token")
    parts = authorization.replace("Bearer fanaka-token-", "").split("-", 1)
    if len(parts) != 2 or not parts[0].isdigit():
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Malformed token")
    user = db.query(User).filter(User.id == int(parts[0]), User.phone_number == parts[1]).first()
    if not user or user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required")
    return user

class DispatchAssignRequest(BaseModel):
    carrier_name: str
    carrier_phone: str
    hub_name: str = ""

class OrderStageRequest(BaseModel):
    status: str  # pending | confirmed | in_transit | delivered

class HubCreateRequest(BaseModel):
    hub_name: str
    county: str
    capacity_tons: float = 50.0
    manager_phone: str = "+254700000000"

class QualityUpdateRequest(BaseModel):
    quality_score: int

@router.get("/overview")
def get_admin_overview(
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    role_counts = dict(db.query(User.role, func.count(User.id)).group_by(User.role).all())
    users = (
        db.query(User)
        .filter(User.role.in_(["farmer", "agro_shop", "supplier", "consumer"]))
        .order_by(User.id.desc())
        .all()
    )
    scans = db.query(Scan).order_by(Scan.id.desc()).limit(40).all()
    payments = db.query(Payment).order_by(Payment.id.desc()).limit(50).all()
    orders = db.query(Order).order_by(Order.id.desc()).limit(50).all()
    hubs = db.query(Hub).order_by(Hub.id.desc()).all()
    products = db.query(Product).order_by(Product.id.desc()).limit(50).all()

    user_map = {u.id: u for u in users}
    product_map = {p.id: p for p in products}

    escrow_held = sum(p.amount for p in payments if p.status == "held")
    escrow_released = sum(p.amount for p in payments if p.status == "released")
    total_commission = sum((p.platform_fee or 0) for p in payments)

    return {
        "counts": {
            "farmer": role_counts.get("farmer", 0),
            "agro_shop": role_counts.get("agro_shop", 0),
            "supplier": role_counts.get("supplier", 0),
            "consumer": role_counts.get("consumer", 0),
        },
        "financials": {
            "escrow_held": escrow_held,
            "escrow_released": escrow_released,
            "total_commission": total_commission,
        },
        "users": [
            {
                "id": u.id,
                "full_name": u.full_name,
                "phone_number": u.phone_number,
                "role": u.role,
                "quality_score": u.quality_score if u.quality_score is not None else 80,
                "has_coords": bool(u.latitude and u.longitude),
            }
            for u in users
        ],
        "products": [
            {
                "id": p.id,
                "name": p.name,
                "category": getattr(p, "category", "Produce"),
                "price": p.price,
                "unit": getattr(p, "unit", "kg"),
                "quantity_available": getattr(p, "quantity_available", 0),
                "seller_name": user_map[p.seller_id].full_name if getattr(p, "seller_id", None) in user_map else "Registered Seller",
                "is_available": getattr(p, "is_available", True),
            }
            for p in products
        ],
        "activity": [
            {
                "id": s.id,
                "farmer_name": user_map[s.farmer_id].full_name if s.farmer_id in user_map else f"User #{s.farmer_id}",
                "crop_type": s.crop_type or "Unknown Crop",
                "diagnosis_name": s.diagnosis_name or "Analyzed",
                "confidence": s.confidence or 0,
                "severity": s.severity or "Low",
                "created_at": s.created_at.isoformat() if s.created_at else "",
            }
            for s in scans
        ],
        "payments": [
            {
                "id": p.id,
                "order_id": p.order_id,
                "payer_phone": p.payer_phone,
                "seller_phone": p.seller_phone or "-",
                "amount": p.amount,
                "platform_fee": p.platform_fee or 0,
                "seller_amount": p.seller_amount or p.amount,
                "mpesa_code": p.mpesa_code or "PENDING",
                "status": p.status,
            }
            for p in payments
        ],
        "logistics": [
            {
                "id": o.id,
                "product_name": product_map[o.product_id].name if o.product_id in product_map else f"Product #{o.product_id}",
                "buyer_name": user_map[o.buyer_id].full_name if o.buyer_id in user_map else f"Buyer #{o.buyer_id}",
                "buyer_phone": user_map[o.buyer_id].phone_number if o.buyer_id in user_map else "",
                "quantity": o.quantity,
                "status": o.status,
                "notes": o.notes or "",
            }
            for o in orders
        ],
        "hubs": [
            {
                "id": h.id,
                "hub_name": h.hub_name,
                "county": h.county,
                "capacity_tons": getattr(h, "capacity_tons", 50),
                "manager_phone": getattr(h, "manager_phone", ""),
            }
            for h in hubs
        ],
    }

@router.post("/hubs")
def create_hub(
    payload: HubCreateRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    hub = Hub(
        hub_name=payload.hub_name,
        county=payload.county,
        capacity_tons=payload.capacity_tons,
        manager_phone=payload.manager_phone,
    )
    db.add(hub)
    db.commit()
    db.refresh(hub)
    return {"id": hub.id, "hub_name": hub.hub_name, "county": hub.county}

@router.patch("/users/{user_id}/quality")
def update_user_quality(
    user_id: int,
    payload: QualityUpdateRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.quality_score = max(0, min(100, payload.quality_score))
    db.commit()
    return {"id": user.id, "quality_score": user.quality_score}

@router.patch("/products/{product_id}/toggle")
def toggle_product_status(
    product_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    if hasattr(product, "is_available"):
        product.is_available = not bool(product.is_available)
        db.commit()
        return {"id": product.id, "is_available": product.is_available}
    return {"id": product.id, "is_available": True}

@router.patch("/orders/{order_id}/dispatch")
def assign_order_dispatch(
    order_id: int,
    payload: DispatchAssignRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    hub_tag = f" | Hub: {payload.hub_name}" if payload.hub_name else ""
    order.notes = f"Carrier: {payload.carrier_name} ({payload.carrier_phone}){hub_tag}"
    order.status = "in_transit"
    db.commit()
    return {"id": order.id, "status": order.status, "notes": order.notes}

@router.patch("/orders/{order_id}/status")
def update_order_status(
    order_id: int,
    payload: OrderStageRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    order.status = payload.status
    if payload.status == "delivered":
        payment = db.query(Payment).filter(Payment.order_id == order.id).first()
        if payment and payment.status != "released":
            payment.status = "released"
    db.commit()
    return {"id": order.id, "status": order.status}

@router.post("/seed-demo")
def seed_demo_workspace(
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    if db.query(Hub).count() == 0:
        db.add_all([
            Hub(hub_name="Machakos Aggregation Hub", county="Machakos", capacity_tons=120, manager_phone="+254711223344"),
            Hub(hub_name="Mlolongo Cold Chain Depot", county="Machakos", capacity_tons=85, manager_phone="+254722334455"),
            Hub(hub_name="Eldoret Grain Silo", county="Uasin Gishu", capacity_tons=250, manager_phone="+254733445566"),
        ])
        db.commit()

    demo_accounts = [
        ("Mwende Wambua", "+254712340001", "farmer", 94, -1.5177, 37.2634),
        ("Kamba Agro-Vet & Inputs", "+254712340002", "agro_shop", 97, -1.5210, 37.2690),
        ("Rift Valley Grain Suppliers", "+254712340003", "supplier", 91, 0.5143, 35.2698),
        ("Nairobi Fresh Grocer Ltd", "+254712340004", "consumer", 89, -1.2921, 36.8219),
    ]
    for name, phone, role, score, lat, lng in demo_accounts:
        if not db.query(User).filter(User.phone_number == phone).first():
            db.add(User(
                full_name=name,
                phone_number=phone,
                password_hash="demo_seeded",
                role=role,
                quality_score=score,
                latitude=lat,
                longitude=lng,
            ))
    db.commit()

    farmer = db.query(User).filter(User.role == "farmer").first()
    agro = db.query(User).filter(User.role == "agro_shop").first()
    buyer = db.query(User).filter(User.role == "consumer").first() or farmer

    if db.query(Product).count() == 0 and farmer:
        db.add_all([
            Product(name="Grade-A White Maize (90kg Bag)", category="Grains", price=4200, unit="bag", quantity_available=60, seller_id=farmer.id, is_available=True),
            Product(name="Certified DAP Fertilizer (50kg)", category="Inputs", price=5800, unit="bag", quantity_available=40, seller_id=(agro.id if agro else farmer.id), is_available=True),
            Product(name="Hass Avocados (Export Crate)", category="Horticulture", price=2600, unit="crate", quantity_available=35, seller_id=farmer.id, is_available=True),
        ])
        db.commit()

    product = db.query(Product).first()
    if db.query(Order).count() == 0 and product and buyer:
        o1 = Order(product_id=product.id, buyer_id=buyer.id, quantity=10, total_price=42000, status="pending", notes="")
        o2 = Order(product_id=product.id, buyer_id=buyer.id, quantity=5, total_price=21000, status="in_transit", notes="Carrier: Peter Mutua (+254720998877) | Hub: Machakos Aggregation Hub")
        db.add_all([o1, o2])
        db.commit()
        db.refresh(o1)
        db.refresh(o2)
        db.add_all([
            Payment(order_id=o1.id, payer_phone=buyer.phone_number, seller_phone=farmer.phone_number, amount=42000, platform_fee=2100, seller_amount=39900, mpesa_code="SLK89P2X1M", status="held"),
            Payment(order_id=o2.id, payer_phone=buyer.phone_number, seller_phone=farmer.phone_number, amount=21000, platform_fee=1050, seller_amount=19950, mpesa_code="SLK91Q7R4N", status="held"),
        ])
        db.commit()

    if db.query(Scan).count() == 0 and farmer:
        db.add_all([
            Scan(farmer_id=farmer.id, crop_type="Maize", diagnosis_name="Fall Armyworm Early Leaf Damage", confidence=94, severity="High"),
            Scan(farmer_id=farmer.id, crop_type="Tomato", diagnosis_name="Early Blight (Alternaria solani)", confidence=89, severity="Medium"),
            Scan(farmer_id=farmer.id, crop_type="Avocado", diagnosis_name="Healthy Canopy - Optimal Vigour", confidence=98, severity="Low"),
        ])
        db.commit()

    return {"status": "seeded"}
