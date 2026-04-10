#!/usr/bin/env python3
"""
Seed trusted devices into the database with API keys for authentication.
Run this script once to initialize the trusted device registry.

Example usage:
    python3 seed_trusted_devices.py
"""

import secrets

from app.db.init_db import init_db
from app.db.session import SessionLocal
from app.models import Device


def generate_api_key(length: int = 32) -> str:
    """Generate a secure random API key."""
    return secrets.token_urlsafe(length)


def seed_devices():
    """Seed initial trusted devices with API keys."""
    # Ensure tables/columns exist even if DB was deleted or is from older schema.
    init_db()
    db = SessionLocal()

    try:
        # Check if devices already exist
        existing = db.query(Device).filter(Device.is_trusted == True).count()
        if existing > 0:
            print(f"✓ {existing} trusted devices already exist. Skipping seed.")
            return

        # Define trusted devices
        trusted_devices = [
            {
                "device_id": "ESP32-PIR-001",
                "name": "Garage PIR Sensor",
                "type": "pir",
                "location": "Garage",
                "status": "online",
                "last_seen": "2025-01-01T00:00:00Z",
                "security_state": "armed",
                "telemetry_state": "active",
                "battery": 95,
                "signal": 85,
                "health": 95,
            },
            {
                "device_id": "FRONT-DOOR-LOCK-001",
                "name": "Front Door Contact",
                "type": "door",
                "location": "Front Door",
                "status": "online",
                "last_seen": "2025-01-01T00:00:00Z",
                "security_state": "armed",
                "telemetry_state": "active",
                "battery": 92,
                "signal": 89,
                "health": 92,
            },
            {
                "device_id": "CAM-LIVING-001",
                "name": "Living Room Camera",
                "type": "camera",
                "location": "Living Room",
                "status": "online",
                "last_seen": "2025-01-01T00:00:00Z",
                "security_state": "armed",
                "telemetry_state": "active",
                "battery": None,
                "signal": 92,
                "health": 90,
            },
            {
                "device_id": "GATEWAY-001",
                "name": "Home Security Gateway",
                "type": "gateway",
                "location": "Entryway",
                "status": "online",
                "last_seen": "2025-01-01T00:00:00Z",
                "security_state": "armed",
                "telemetry_state": "active",
                "battery": None,
                "signal": 100,
                "health": 100,
            },
        ]

        seeded_devices = []

        for device_data in trusted_devices:
            api_key = generate_api_key()

            device = Device(
                device_id=device_data["device_id"],
                name=device_data["name"],
                type=device_data["type"],
                location=device_data["location"],
                status=device_data["status"],
                last_seen=device_data["last_seen"],
                security_state=device_data["security_state"],
                telemetry_state=device_data["telemetry_state"],
                battery=device_data["battery"],
                signal=device_data["signal"],
                health=device_data["health"],
                api_key=api_key,
                is_trusted=True,
                is_active=True,
            )

            db.add(device)
            seeded_devices.append((device_data["device_id"], device_data["name"], api_key))

        db.commit()

        print("✓ Trusted devices seeded successfully:\n")
        for device_id, device_name, api_key in seeded_devices:
            print(f"  Device ID: {device_id}")
            print(f"  Name: {device_name}")
            print(f"  API Key: {api_key}")
            print()

        print("Store these API keys securely (e.g., in environment variables or config files).")
        print("Use the api_key field in event payloads to authenticate.")

    except Exception as e:
        db.rollback()
        print(f"✗ Error seeding devices: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed_devices()
