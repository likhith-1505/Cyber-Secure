#!/usr/bin/env bash
set -euo pipefail

API_BASE="${API_BASE:-http://127.0.0.1:8000}"
EVENTS_URL="${API_BASE}/api/events"
CAMERA_URL="${API_BASE}/api/camera/intelligence/infer-and-forward"
DEFAULT_IMAGE_PATH="/home/arc/Documents/Important/HomeIntrusion-Detection/backend/test_images/bus.jpg"

print_usage() {
  cat <<EOF
Usage:
  ./demo_scenarios.sh pir
  ./demo_scenarios.sh unauthorized
  ./demo_scenarios.sh camera [image_path]
  ./demo_scenarios.sh all [image_path]

Environment:
  API_BASE           Optional backend base URL (default: http://127.0.0.1:8000)
  PIR_API_KEY        Required for pir/all
  CAM_API_KEY        Required for camera/all

Examples:
  ./demo_scenarios.sh pir
  ./demo_scenarios.sh unauthorized
  ./demo_scenarios.sh camera
  ./demo_scenarios.sh camera /abs/path/to/image.jpg
EOF
}

require_env() {
  local name="$1"
  if [[ -z "${!name:-}" ]]; then
    echo "Missing required env var: ${name}" >&2
    exit 1
  fi
}

check_backend() {
  local health
  if ! health=$(curl -sS "${API_BASE}/health"); then
    echo "Backend is not reachable at ${API_BASE}" >&2
    exit 1
  fi
  echo "Backend OK: ${health}"
}

scenario_pir() {
  require_env "PIR_API_KEY"
  echo "Running scenario: PIR intrusion event"
  curl -sS -X POST "${EVENTS_URL}" \
    -H "Content-Type: application/json" \
    -d "{\"device_id\":\"ESP32-PIR-001\",\"device_name\":\"Garage PIR Sensor\",\"source_device\":\"Garage PIR Sensor\",\"source_type\":\"Sensor\",\"sensor_type\":\"PIR\",\"event_type\":\"motion_detected\",\"severity\":\"High\",\"room_location\":\"Garage\",\"action_taken\":\"Demo PIR intrusion trigger\",\"api_key\":\"${PIR_API_KEY}\"}"
  echo
}

scenario_unauthorized() {
  echo "Running scenario: unauthorized device rejection"
  curl -sS -X POST "${EVENTS_URL}" \
    -H "Content-Type: application/json" \
    -d "{\"device_id\":\"ROGUE-DEVICE-999\",\"device_name\":\"Garage Motion Sensor\",\"source_device\":\"Garage Motion Sensor\",\"event_type\":\"unknown_device_attempt\",\"severity\":\"Critical\",\"room_location\":\"Garage\",\"action_taken\":\"Demo unauthorized device attempt\"}"
  echo
}

scenario_camera() {
  local image_path="${1:-$DEFAULT_IMAGE_PATH}"
  require_env "CAM_API_KEY"

  if [[ ! -f "$image_path" ]]; then
    echo "Image not found: $image_path" >&2
    exit 1
  fi

  echo "Running scenario: camera intelligence person detection"
  curl -sS -X POST "${CAMERA_URL}" \
    -H "Content-Type: application/json" \
    -d "{\"image_path\":\"${image_path}\",\"confidence_threshold\":0.25,\"forward_context\":{\"device_id\":\"CAM-LIVING-001\",\"device_name\":\"Living Room Camera\",\"source_device\":\"Living Room Camera\",\"api_key\":\"${CAM_API_KEY}\",\"room_location\":\"Living Room\"}}"
  echo
}

main() {
  local scenario="${1:-}"
  local image_path="${2:-$DEFAULT_IMAGE_PATH}"

  if [[ -z "$scenario" ]]; then
    print_usage
    exit 1
  fi

  check_backend

  case "$scenario" in
    pir)
      scenario_pir
      ;;
    unauthorized)
      scenario_unauthorized
      ;;
    camera)
      scenario_camera "$image_path"
      ;;
    all)
      scenario_pir
      scenario_unauthorized
      scenario_camera "$image_path"
      ;;
    -h|--help|help)
      print_usage
      ;;
    *)
      echo "Unknown scenario: $scenario" >&2
      print_usage
      exit 1
      ;;
  esac
}

main "$@"