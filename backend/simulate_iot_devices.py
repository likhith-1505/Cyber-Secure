#!/usr/bin/env python3
"""Simple multi-device IoT event simulator for /api/events."""

from __future__ import annotations

import argparse
import json
import os
import random
import time
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from datetime import datetime, timezone

DEFAULT_ENDPOINT = "http://127.0.0.1:8000/api/events"
SEVERITY_LEVELS = ["Low", "Medium", "High"]
ONLINE_NETWORK_CHOICES = ["online", "online", "online", "online", "online", "unstable", "offline"]
RECOVERING_NETWORK_CHOICES = ["online", "online", "unstable", "unstable", "offline"]

OFFLINE_PAUSE_CHANCE = 0.06
OFFLINE_PAUSE_RANGE_SECONDS = (20, 55)

# Central mapping of device types to alert-engine-compatible event types.
# All simulated devices must generate only these event types for alerts to fire.
EVENT_TYPE_MAP = {
    "pir": "motion_detected",
    "door": "lock_access_denied",
    "camera": "camera_human_detected",
    "gateway": "unknown_device_attempt",
}

REQUIRED_KEY_ENV_VARS = [
    "PIR_API_KEY",
    "DOOR_API_KEY",
    "CAM_API_KEY",
    "GATEWAY_API_KEY",
]

DEFAULT_CAMERA_IMAGE_PATH = os.environ.get(
    "SIM_CAMERA_IMAGE_PATH",
    "/home/arc/Documents/Important/HomeIntrusion-Detection/backend/test_images/bus.jpg",
)


@dataclass
class SimDevice:
    device_id: str
    device_name: str
    source_type: str
    sensor_type: str | None
    room_location: str
    event_types: list[str]
    battery_level: float
    signal_strength: int
    api_key: str | None = None
    next_emit_at: float = field(default_factory=lambda: time.time() + random.uniform(2, 8))
    offline_until: float = 0.0
    recovering_until: float = 0.0

    def build_payload(self, now: float) -> dict[str, object]:
        event_type = random.choice(self.event_types)
        severity = random.choice(SEVERITY_LEVELS)

        # Battery drains slowly over time and never drops below 1.
        self.battery_level = max(1.0, self.battery_level - random.uniform(0.02, 0.18))

        # Signal varies naturally with a bounded random walk.
        signal_delta = random.randint(-4, 3)
        self.signal_strength = max(35, min(100, self.signal_strength + signal_delta))

        if now < self.recovering_until:
            network_status = random.choice(RECOVERING_NETWORK_CHOICES)
        else:
            network_status = random.choice(ONLINE_NETWORK_CHOICES)

        payload = {
            "event_type": event_type,
            "severity": severity,
            "room_location": self.room_location,
            "device_id": self.device_id,
            "device_name": self.device_name,
            "source_device": self.device_name,
            "source_type": self.source_type,
            "sensor_type": self.sensor_type,
            "battery_level": int(round(self.battery_level)),
            "signal_strength": self.signal_strength,
            "network_status": network_status,
            "timestamp": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "action_taken": f"Simulated {event_type} from {self.device_name}",
        }

        # Add API key if present (required for trusted devices)
        if self.api_key:
            payload["api_key"] = self.api_key

        # Provide a local image reference so camera events can trigger automatic DL inference.
        if self.source_type.strip().lower() == "camera":
            payload["image_url"] = DEFAULT_CAMERA_IMAGE_PATH
            payload["capture_reference"] = DEFAULT_CAMERA_IMAGE_PATH

        return payload


def post_json(endpoint: str, payload: dict[str, object], timeout_seconds: float = 10.0) -> tuple[int, str]:
    data = json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(
        endpoint,
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    try:
        with urllib.request.urlopen(request, timeout=timeout_seconds) as response:
            body = response.read().decode("utf-8", errors="replace")
            return response.status, body
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        return exc.code, body


def build_devices() -> list[SimDevice]:
    # Read API keys from environment variables.
    # These will be set after running seed_trusted_devices.py.
    pir_key = os.environ.get("PIR_API_KEY")
    door_key = os.environ.get("DOOR_API_KEY")
    cam_key = os.environ.get("CAM_API_KEY")
    gw_key = os.environ.get("GATEWAY_API_KEY")

    return [
        SimDevice(
            device_id="ESP32-PIR-001",
            device_name="Garage PIR Sensor",
            source_type="Sensor",
            sensor_type="PIR",
            room_location="Garage",
            event_types=[EVENT_TYPE_MAP["pir"]],
            battery_level=96.0,
            signal_strength=86,
            api_key=pir_key,
        ),
        SimDevice(
            device_id="FRONT-DOOR-LOCK-001",
            device_name="Front Door Contact",
            source_type="Sensor",
            sensor_type="Door",
            room_location="Front Door",
            event_types=[EVENT_TYPE_MAP["door"]],
            battery_level=93.0,
            signal_strength=82,
            api_key=door_key,
        ),
        SimDevice(
            device_id="CAM-LIVING-001",
            device_name="Living Room Camera",
            source_type="Camera",
            sensor_type="Camera",
            room_location="Living Room",
            event_types=[EVENT_TYPE_MAP["camera"]],
            battery_level=88.0,
            signal_strength=79,
            api_key=cam_key,
        ),
        SimDevice(
            device_id="GATEWAY-001",
            device_name="Home Security Gateway",
            source_type="Gateway",
            sensor_type=None,
            room_location="Network",
            event_types=[EVENT_TYPE_MAP["gateway"]],
            battery_level=100.0,
            signal_strength=95,
            api_key=gw_key,
        ),
    ]


def run_simulator(endpoint: str) -> None:
    devices = build_devices()
    print(f"Starting multi-device simulator -> {endpoint}")
    print("Press Ctrl+C to stop")

    while True:
        now = time.time()
        due_devices = [device for device in devices if now >= device.next_emit_at]

        for device in due_devices:
            if device.offline_until > now:
                continue

            if device.offline_until and now >= device.offline_until:
                device.offline_until = 0.0
                device.recovering_until = now + random.uniform(12, 20)
                print(
                    f"{datetime.now().strftime('%H:%M:%S')} | {device.device_name} | recovered and resumed events"
                )

            if random.random() < OFFLINE_PAUSE_CHANCE:
                pause_for = random.uniform(*OFFLINE_PAUSE_RANGE_SECONDS)
                device.offline_until = now + pause_for
                device.next_emit_at = device.offline_until + random.uniform(1.0, 4.0)
                print(
                    f"{datetime.now().strftime('%H:%M:%S')} | {device.device_name} | going offline for {int(pause_for)}s"
                )
                continue

            payload = device.build_payload(now)
            status_code, body = post_json(endpoint, payload)

            print(
                " | ".join(
                    [
                        datetime.now().strftime("%H:%M:%S"),
                        f"{device.device_name}",
                        f"event={payload['event_type']}",
                        f"severity={payload['severity']}",
                        f"battery={payload['battery_level']}%",
                        f"signal={payload['signal_strength']}%",
                        f"network={payload['network_status']}",
                        f"http={status_code}",
                    ]
                )
            )

            if status_code < 200 or status_code >= 300:
                print(f"Response body: {body}")

            device.next_emit_at = time.time() + random.uniform(2, 8)

        time.sleep(0.2)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Simulate multiple smart home devices posting to /api/events")
    parser.add_argument(
        "--endpoint",
        default=DEFAULT_ENDPOINT,
        help=f"Events API endpoint (default: {DEFAULT_ENDPOINT})",
    )
    parser.add_argument("--seed", type=int, default=None, help="Optional random seed")
    parser.add_argument(
        "--allow-missing-keys",
        action="store_true",
        help="Allow simulator to run even when API key environment variables are missing",
    )
    return parser.parse_args()


def validate_required_api_keys(allow_missing_keys: bool = False) -> bool:
    missing = [env_name for env_name in REQUIRED_KEY_ENV_VARS if not os.environ.get(env_name)]
    if not missing:
        return True

    if allow_missing_keys:
        print("Warning: running with missing API key environment variables:")
        for env_name in missing:
            print(f"- {env_name}")
        print("Requests from affected devices will likely fail with http=401.")
        return True

    print("Error: missing required API key environment variables.")
    for env_name in missing:
        print(f"- {env_name}")
    print("Export these in the same terminal before starting the simulator, for example:")
    print('  export PIR_API_KEY="<pir-key>"')
    print('  export DOOR_API_KEY="<door-key>"')
    print('  export CAM_API_KEY="<camera-key>"')
    print('  export GATEWAY_API_KEY="<gateway-key>"')
    print("Then run: python3 simulate_iot_devices.py")
    print("Use --allow-missing-keys to bypass this check for troubleshooting.")
    return False


def main() -> None:
    args = parse_args()
    if args.seed is not None:
        random.seed(args.seed)

    if not validate_required_api_keys(allow_missing_keys=args.allow_missing_keys):
        raise SystemExit(1)

    try:
        run_simulator(args.endpoint)
    except KeyboardInterrupt:
        print("\nSimulator stopped.")


if __name__ == "__main__":
    main()
