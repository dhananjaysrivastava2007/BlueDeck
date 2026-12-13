import logging
import os
from xml.sax.saxutils import escape

logger = logging.getLogger(__name__)


def is_twilio_configured() -> bool:
    return bool(
        os.getenv("TWILIO_ACCOUNT_SID", "").strip()
        and os.getenv("TWILIO_AUTH_TOKEN", "").strip()
        and os.getenv("TWILIO_WHATSAPP_FROM", "").strip()
    )


def _normalize_whatsapp_number(phone: str) -> str:
    cleaned = phone.strip().replace(" ", "").replace("-", "")
    if cleaned.startswith("whatsapp:"):
        return cleaned
    if not cleaned.startswith("+"):
        if len(cleaned) == 10 and cleaned.isdigit():
            cleaned = f"+91{cleaned}"
        else:
            cleaned = f"+{cleaned}"
    return f"whatsapp:{cleaned}"


def send_whatsapp_message(
    to_phone: str, body: str, override_to: str | None = None
) -> tuple[bool, str | None, str]:
    """
    Send WhatsApp message via Twilio if credentials are configured.
    If override_to or DEMO_CUSTOMER_PHONE is set, routes outbound messages to that
    real WhatsApp number (ideal for Twilio Sandbox demos).
    Otherwise falls back gracefully to the built-in mock customer chat simulator.
    Returns: (sent_via_twilio, twilio_sid, mode)
    """
    account_sid = os.getenv("TWILIO_ACCOUNT_SID", "").strip()
    auth_token = os.getenv("TWILIO_AUTH_TOKEN", "").strip()
    from_number = os.getenv("TWILIO_WHATSAPP_FROM", "").strip()

    target = (override_to or os.getenv("DEMO_CUSTOMER_PHONE", "")).strip() or to_phone

    if account_sid and auth_token and from_number and target:
        try:
            from twilio.rest import Client

            client = Client(account_sid, auth_token)
            to_wa = _normalize_whatsapp_number(target)
            from_wa = _normalize_whatsapp_number(from_number)
            msg = client.messages.create(
                body=body,
                from_=from_wa,
                to=to_wa,
            )
            return True, msg.sid, "twilio"
        except Exception as exc:
            logger.warning("Twilio send failed, falling back to simulator: %s", exc)
            return False, None, "simulator"

    return False, None, "simulator"


def format_twiml_message(text: str) -> str:
    return f'<?xml version="1.0" encoding="UTF-8"?><Response><Message>{escape(text)}</Message></Response>'
