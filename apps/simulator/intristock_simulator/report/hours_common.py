"""O que os separadores dos Horários partilham: a hora de Lisboa, os trades fechados, o nome
de cada entrada e as médias."""

import math
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from ..engine.entries import normalize
from ..engine.models import Trade
from .hour_map import TIMEZONE
from .overview import risk_r

ZONE = ZoneInfo(TIMEZONE)
HOUR_MS = 3_600_000
DAY_MINUTES = 1440
# A madrugada: os stops que caem entre as 00h e as 06h (inclusive)
EARLY_LAST_HOUR = 6
# Os motivos de saída que os gráficos separam; os outros (sinal, liquidação, contrário,
# período excluído) juntam-se em `other`
REASONS = ("stop_loss", "take_profit", "trailing_stop", "break_even", "time")
WIN_REASONS = ("take_profit", "trailing_stop", "break_even")


def local(ms: int) -> datetime:
    """Um instante em ms UTC na hora de Lisboa (com a hora de verão)."""
    return datetime.fromtimestamp(ms / 1000, tz=timezone.utc).astimezone(ZONE)


def closed(trades: list[Trade]) -> list[Trade]:
    """Os trades fechados: os abertos no fim (saída `end`) ainda não têm resultado."""
    return [trade for trade in trades if trade.exit_reason != "end"]


def reason(trade: Trade) -> str:
    return trade.exit_reason if trade.exit_reason in REASONS else "other"


def is_win_exit(trade: Trade) -> bool:
    """Uma saída a ganhar: alvo, trailing ou break-even com P&L positivo."""
    return trade.exit_reason in WIN_REASONS and trade.pnl > 0


def is_early_stop(trade: Trade) -> bool:
    return trade.exit_reason == "stop_loss" and local(trade.exit_time).hour <= EARLY_LAST_HOUR


def entries_of(trades: list[Trade], strategy: dict) -> list[dict]:
    """As entradas que abriram trades, com o nome da estratégia (vazio = o ecrã escreve
    «Entrada N»)."""
    entries = normalize(strategy)
    used = sorted({trade.entry_rule for trade in trades})
    return [
        {"rule": rule, "name": (entries[rule - 1].get("name") or "").strip() if 0 < rule <= len(entries) else ""}
        for rule in used
    ]


def mean(values: list[float]) -> float | None:
    values = [value for value in values if value is not None and math.isfinite(value)]
    return sum(values) / len(values) if values else None


def win_rate(trades: list[Trade]) -> float | None:
    return sum(trade.pnl > 0 for trade in trades) / len(trades) * 100 if trades else None


def expectancy_r(trades: list[Trade]) -> float | None:
    """A expectancy em R: a média do R dos que têm stop."""
    return mean([risk_r(trade) for trade in trades])


def mean_bars(trades: list[Trade]) -> float | None:
    return mean([trade.bars for trade in trades if trade.bars is not None])


def circular_minutes(times: list[int]) -> float | None:
    """A média circular das horas do dia (em minutos de Lisboa): 23h e 01h dão 00h, não 12h."""
    if not times:
        return None
    sin = cos = 0.0
    for ms in times:
        moment = local(ms)
        angle = (moment.hour * 60 + moment.minute) / DAY_MINUTES * 2 * math.pi
        sin += math.sin(angle)
        cos += math.cos(angle)
    if abs(sin) < 1e-9 and abs(cos) < 1e-9:
        return None
    return (math.atan2(sin, cos) / (2 * math.pi) * DAY_MINUTES) % DAY_MINUTES
