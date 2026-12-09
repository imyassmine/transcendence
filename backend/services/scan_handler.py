import logging
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path
from uuid import UUID, uuid4

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from ia.links.dataset import DeletionDataset
from ia.links.domains import normalize_domain, registrable_domain
from models import Organisations, Scans
from schemas import NotificationEvent, NotificationType
from services import gmail_client
from services.gmail_client import GmailClient, GmailError, Mail
from services.notification_handler import create_notification_event_handler
from services.scoring import categorize, compute_risk, data_kinds, site_name

logger = logging.getLogger(__name__)

DATASET_PATH = (
    Path(__file__).resolve().parents[1]
    / "ia"
    / "links"
    / "data"
    / "jdm_sites.json"
)
MAX_MESSAGES = 500
STALE_AFTER = timedelta(minutes=10)
SIGNAL_PHRASES = {
    "welcome": ("welcome", "bienvenue", "bienvenido", "willkommen"),
    "verify": (
        "verify your",
        "confirm your",
        "activate your",
        "vérifiez",
        "confirmez",
        "verifica tu",
        "confirma tu",
        "bestätigen sie",
    ),
    "signup": (
        "thanks for signing up",
        "thank you for registering",
        "your registration",
        "account created",
        "votre inscription",
        "compte créé",
        "tu registro",
        "ihre registrierung",
    ),
    "password": (
        "password reset",
        "reset your password",
        "réinitialisation",
        "mot de passe",
        "contraseña",
        "passwort",
    ),
    "order": (
        "your order",
        "order confirmation",
        "your receipt",
        "votre commande",
        "tu pedido",
        "ihre bestellung",
    ),
}
SCAN_QUERY = (
    "subject:("
    + " OR ".join(
        f'"{phrase}"'
        for phrases in SIGNAL_PHRASES.values()
        for phrase in phrases
    )
    + ") -from:me"
)
IGNORED_DOMAINS = set(
    (
        "gmail.com googlemail.com outlook.com hotmail.com live.com "
        "msn.com yahoo.com icloud.com me.com proton.me protonmail.com "
        "aol.com gmx.com gmx.de web.de laposte.net"
    ).split()
)


@dataclass
class Finding:
    domain: str
    first_seen: datetime
    last_seen: datetime
    emails: int = 0
    marketing: bool = False
    signals: set[str] = field(default_factory=set)


@lru_cache
def load_dataset() -> DeletionDataset:
    return DeletionDataset.from_file(DATASET_PATH)


def subject_signals(subject: str) -> set[str]:
    text = subject.lower()
    return {
        name
        for name, phrases in SIGNAL_PHRASES.items()
        if any(phrase in text for phrase in phrases)
    }


def group_mails(mails: Iterable[Mail]) -> dict[str, Finding]:
    found: dict[str, Finding] = {}
    for mail in mails:
        domain = registrable_domain(normalize_domain(mail.sender))
        if "." not in domain or domain in IGNORED_DOMAINS:
            continue
        finding = found.setdefault(
            domain, Finding(domain, mail.date, mail.date)
        )
        finding.emails += 1
        finding.first_seen = min(finding.first_seen, mail.date)
        finding.last_seen = max(finding.last_seen, mail.date)
        finding.marketing = finding.marketing or mail.unsubscribe
        finding.signals |= subject_signals(mail.subject)
    return found


def merge(
    org: Organisations,
    finding: Finding,
    difficulty: str | None,
    now: datetime,
) -> None:
    org.emails = max(org.emails, finding.emails)
    org.first_seen = min(org.first_seen, finding.first_seen)
    org.last_seen = max(org.last_seen, finding.last_seen)
    org.marketing = org.marketing or finding.marketing
    org.signals = sorted(set(org.signals) | finding.signals)
    org.risk = compute_risk(
        org.type, difficulty, org.emails, org.last_seen, org.marketing, now
    )


async def save_findings(
    session: AsyncSession, user_id: UUID, findings: dict[str, Finding]
) -> int:
    now = datetime.now(timezone.utc)
    dataset = load_dataset()
    rows = await session.scalars(
        select(Organisations).where(Organisations.user_id == user_id)
    )
    existing = {org.domain: org for org in rows}
    created = 0
    for domain, finding in findings.items():
        entry = dataset.lookup(domain)
        service = entry["service"] if entry else None
        difficulty = entry["difficulty"] if entry else None
        org = existing.get(domain)
        if org is None:
            category = categorize(domain)
            org = Organisations(
                user_id=user_id,
                domain=domain,
                site=site_name(domain, service),
                type=category,
                found=data_kinds(category),
                signals=[],
                emails=0,
                marketing=False,
                risk=0,
                first_seen=finding.first_seen,
                last_seen=finding.last_seen,
            )
            session.add(org)
            created += 1
        merge(org, finding, difficulty, now)
    return created


async def expire_stale_scans(session: AsyncSession, user_id: UUID) -> None:
    await session.execute(
        update(Scans)
        .where(
            Scans.user_id == user_id,
            Scans.status == "running",
            Scans.started_at < datetime.now(timezone.utc) - STALE_AFTER,
        )
        .values(status="failed", error="interrupted", finished_at=func.now())
    )


async def begin_scan(session: AsyncSession, user_id: UUID) -> Scans | None:
    await expire_stale_scans(session, user_id)
    scan = Scans(user_id=user_id)
    session.add(scan)
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        return None
    return scan


async def latest_scan(session: AsyncSession, user_id: UUID) -> Scans | None:
    await expire_stale_scans(session, user_id)
    await session.commit()
    return await session.scalar(
        select(Scans)
        .where(Scans.user_id == user_id)
        .order_by(Scans.started_at.desc())
        .limit(1)
    )


async def collect(
    session: AsyncSession, user_id: UUID, token: str
) -> dict[str, int]:
    async with gmail_client.new_http_client() as http:
        gmail = GmailClient(http, token)
        ids = await gmail.list_ids(SCAN_QUERY, MAX_MESSAGES)
        mails = await gmail.fetch_many(ids)
    findings = group_mails(mails)
    created = await save_findings(session, user_id, findings)
    await session.commit()
    return {
        "messages_scanned": len(mails),
        "organisations_found": len(findings),
        "organisations_new": created,
    }


async def finish_scan(
    factory: async_sessionmaker[AsyncSession], scan_id: UUID, **values
) -> None:
    async with factory() as session:
        await session.execute(
            update(Scans)
            .where(Scans.id == scan_id)
            .values(finished_at=func.now(), **values)
        )
        await session.commit()


async def notify(
    factory: async_sessionmaker[AsyncSession], user_id: UUID, ok: bool
) -> None:
    kind = (
        NotificationType.SCAN_COMPLETED
        if ok
        else NotificationType.SCAN_FAILED
    )
    event = NotificationEvent(
        event_id=uuid4(),
        user_id=user_id,
        type=kind,
        created_at=datetime.now(timezone.utc),
        meta_data={"platform_name": "Gmail"},
    )
    try:
        async with factory() as session:
            await create_notification_event_handler(event, session)
            await session.commit()
    except Exception:
        logger.exception("scan notification failed")


async def run_scan(
    factory: async_sessionmaker[AsyncSession],
    scan_id: UUID,
    user_id: UUID,
    token: str,
) -> None:
    try:
        async with factory() as session:
            counts = await collect(session, user_id, token)
        values = {"status": "completed", **counts}
    except GmailError as error:
        values = {"status": "failed", "error": error.code}
    except Exception:
        logger.exception("scan %s failed", scan_id)
        values = {"status": "failed", "error": "scan_failed"}
    await finish_scan(factory, scan_id, **values)
    await notify(factory, user_id, values["status"] == "completed")
