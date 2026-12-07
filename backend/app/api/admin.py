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

class ProductCreateRequest(BaseModel):
    name: str
    category: str = "Produce"
    price: float
    unit: str = "kg"
    quantity_available: int = 10
    seller_id: int | None = None

class OrderCreateRequest(BaseModel):
    product_id: int
    buyer_id: int
    quantity: int = 1
    mpesa_code: str = ""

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
                "seller_name": user_map[p.seller_id].full_name if getattr(p, "seller_id", None) in user_map else "Admin / Verified",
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
        hub_name=payload.hub_name.strip(),
        county=payload.county.strip(),
        capacity_tons=payload.capacity_tons,
        manager_phone=payload.manager_phone.strip(),
    )
    db.add(hub)
    db.commit()
    db.refresh(hub)
    return {"id": hub.id, "hub_name": hub.hub_name, "county": hub.county}

@router.delete("/hubs/{hub_id}")
def delete_hub(
    hub_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    hub = db.query(Hub).filter(Hub.id == hub_id).first()
    if not hub:
        raise HTTPException(status_code=404, detail="Hub not found")
    db.delete(hub)
    db.commit()
    return {"deleted": hub_id}

@router.post("/products")
def create_product(
    payload: ProductCreateRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    seller_id = payload.seller_id or admin.id
    product = Product(
        name=payload.name.strip(),
        category=payload.category.strip(),
        price=payload.price,
        unit=payload.unit.strip(),
        quantity_available=payload.quantity_available,
        seller_id=seller_id,
        is_available=True,
    )
    db.add(product)
    db.commit()
    db.refresh(product)
    return {"id": product.id, "name": product.name}

@router.post("/orders")
def create_order_entry(
    payload: OrderCreateRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    product = db.query(Product).filter(Product.id == payload.product_id).first()
    buyer = db.query(User).filter(User.id == payload.buyer_id).first()
    if not product or not buyer:
        raise HTTPException(status_code=404, detail="Product or buyer not found")
    total = float(product.price) * max(1, payload.quantity)
    order = Order(
        product_id=product.id,
        buyer_id=buyer.id,
        quantity=max(1, payload.quantity),
        total_price=total,
        status="pending",
        notes="",
    )
    db.add(order)
    db.commit()
    db.refresh(order)

    if payload.mpesa_code.strip():
        seller = db.query(User).filter(User.id == product.seller_id).first()
        fee = round(total * 0.05, 2)
        payment = Payment(
            order_id=order.id,
            payer_phone=buyer.phone_number,
            seller_phone=seller.phone_number if seller else admin.phone_number,
            amount=total,
            platform_fee=fee,
            seller_amount=total - fee,
            mpesa_code=payload.mpesa_code.strip().upper(),
            status="held",
        )
        db.add(payment)
        db.commit()

    return {"id": order.id, "status": order.status}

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
