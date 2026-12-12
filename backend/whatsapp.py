import os
import logging

logger = logging.getLogger(__name__)


def send_whatsapp_message(to_phone: str, body: str) -> tuple[bool, str | None, str]:
    """
    Send WhatsApp message via Twilio if credentials are configured.
    Otherwise falls back gracefully to the built-in mock customer chat simulator.
    Returns: (sent_via_twilio, twilio_sid, mode)
    """
    account_sid = os.getenv("TWILIO_ACCOUNT_SID", "").strip()
    auth_token = os.getenv("TWILIO_AUTH_TOKEN", "").strip()
    from_number = os.getenv("TWILIO_WHATSAPP_FROM", "").strip()

    if account_sid and auth_token and from_number:
        try:
            from twilio.rest import Client

            client = Client(account_sid, auth_token)
            to_wa = to_phone if to_phone.startswith("whatsapp:") else f"whatsapp:{to_phone}"
            msg = client.messages.create(
                body=body,
                from_=from_number,
                to=to_wa,
            )
            return True, msg.sid, "twilio"
        except Exception as exc:
            logger.warning("Twilio send failed, falling back to simulator: %s", exc)
            return False, None, "simulator"

    return False, None, "simulator"
