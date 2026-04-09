from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Alert, Device, Event

router = APIRouter()


@router.get("/dashboard")
def get_dashboard(db: Session = Depends(get_db)) -> dict[str, object]:
    # Query real data from database
    total_devices = db.query(Device).count()
    devices_online = db.query(Device).filter(Device.status == "Online").count()
    
    # Count active alerts (Open or Investigating)
    active_alerts = db.query(Alert).filter(
        Alert.status.in_(["Open", "Investigating"])
    ).count()
    
    # Count intrusion events today (based on event insertion, not event timestamp)
    now = datetime.now(timezone.utc)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    intrusion_events_today = db.query(Event).filter(
        Event.created_at >= today_start,
        Event.event_type.in_([
            "unknown_device_attempt",
            "camera_human_detected",
            "lock_access_denied"
        ])
    ).count()
    
    # Count failed access attempts (lock_access_denied events)
    failed_access_attempts = db.query(Event).filter(
        Event.event_type == "lock_access_denied"
    ).count()
    
    # Get recent alerts (top 3 most recently created)
    recent_alerts_data = db.query(Alert).order_by(Alert.created_at.desc()).limit(3).all()
    recent_alerts = [
        {
            "id": alert.alert_id,
            "type": alert.title,
            "zone": alert.location,
            "severity": alert.severity,
            "status": alert.status,
        }
        for alert in recent_alerts_data
    ]
    
    # Get recent events for activity feed (top 4 most recently created)
    recent_events = db.query(Event).order_by(Event.created_at.desc()).limit(4).all()
    liveActivity = [
        {
            "time": "Just now" if i == 0 else f"{i} event(s) ago",
            "action": f"Event: {event.event_type.replace('_', ' ').title()}",
            "zone": event.location,
            "level": event.severity.lower() if event.severity in ["Critical", "High"] else "Info",
        }
        for i, event in enumerate(recent_events)
    ]
    
    # Ensure at least 4 activity items (pad with static ones if needed)
    while len(liveActivity) < 4:
        liveActivity.append({
            "time": "Monitoring",
            "action": "System monitoring active",
            "zone": "Security Pipeline",
            "level": "Info",
        })
    
    # Count alerts by severity
    severity_counts = {}
    for severity in ["Critical", "High", "Medium", "Low"]:
        count = db.query(Alert).filter(Alert.severity == severity).count()
        severity_counts[severity] = max(1, count)  # Ensure at least 1 for visualization
    
    severityData = [
        {"name": "Critical", "value": severity_counts["Critical"], "color": "#ef4444"},
        {"name": "High", "value": severity_counts["High"], "color": "#f97316"},
        {"name": "Medium", "value": severity_counts["Medium"], "color": "#a855f7"},
        {"name": "Low", "value": severity_counts["Low"], "color": "#22c55e"},
    ]
    
    # Build alerts over time (aggregated by hour for last 24 hours)
    alerts_over_time = []
    for i in range(23, -1, -1):
        hour_start = now.replace(hour=i, minute=0, second=0, microsecond=0)
        hour_end = hour_start + timedelta(hours=1)
        count = db.query(Alert).filter(
            Alert.created_at >= hour_start,
            Alert.created_at < hour_end,
        ).count()
        alerts_over_time.append({
            "hour": f"{i:02d}:00",
            "alerts": max(0, count),
        })
    
    # Compute security score based on active alerts and devices
    base_score = 100
    alert_penalty = min(active_alerts * 5, 40)  # Up to 40 points for alerts
    offline_penalty = max(0, ((total_devices - devices_online) / max(1, total_devices)) * 20)
    security_score = max(0, base_score - alert_penalty - int(offline_penalty))
    
    return {
        "status": "success",
        "data": {
            "summary": {
                "total_devices": total_devices,
                "devices_online": devices_online,
                "active_alerts": active_alerts,
                "intrusion_events_today": intrusion_events_today,
                "failed_access_attempts": failed_access_attempts,
                "security_score": security_score,
            },
            "alerts_over_time": alerts_over_time,
            "recentAlerts": recent_alerts,
            "liveActivity": liveActivity,
            "severityData": severityData,
        },
    }
