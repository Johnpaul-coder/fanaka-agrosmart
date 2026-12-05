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
    hubs = db.query(Hub).all()

    user_map = {u.id: u for u in users}
    product_map = {p.id: p for p in db.query(Product).all()}

    return {
        "counts": {
            "farmer": role_counts.get("farmer", 0),
            "agro_shop": role_counts.get("agro_shop", 0),
            "supplier": role_counts.get("supplier", 0),
            "consumer": role_counts.get("consumer", 0),
        },
        "users": [
            {
                "id": u.id,
                "full_name": u.full_name,
                "phone_number": u.phone_number,
                "role": u.role,
                "quality_score": u.quality_score,
                "has_coords": bool(u.latitude and u.longitude),
            }
            for u in users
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
                "seller_phone": p.seller_phone or "—",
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
        "hubs": [{"id": h.id, "hub_name": h.hub_name, "county": h.county} for h in hubs],
    }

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
