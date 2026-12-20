"""Sessões e gaps → Momentos-chave: o P&L médio por trade conforme a hora de entrada face a
três momentos (a abertura de Nova Iorque às 09h30 de lá, a vela diária das 00h UTC e a
abertura de Londres às 08h de lá) e quantas vezes se passa cada momento com posição aberta.

Cada barra é uma hora a contar do momento: «-1h» são os trades que entraram na hora antes,
«0» (a abertura) os da primeira hora. As aberturas de Nova Iorque e Londres só contam de
segunda a sexta (na hora de lá); a vela diária todos os dias. Na tabela, «com posição» são as
vezes em que havia um trade aberto nesse instante, «% dias» essas sobre todas as vezes do
período e o P&L o dos trades fechados que passaram por pelo menos uma. As horas de Lisboa de
cada momento são as que houve (uma ou duas, com a mudança de hora). O ecrã só desenha.
"""

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import numpy as np

from ..engine.models import Trade
from ..market.candles import Candles
from .hours_common import ZONE, closed
from .sessions_common import HOUR_MS, UTC, covering, mean_pnl, money, zoned

# (nome, fuso, hora, minuto, horas antes, horas depois — a última incluída —, só dias úteis)
AROUND = (
    ("ny_open", "America/New_York", 9, 30, 3, 4, True),
    ("daily", "UTC", 0, 0, 3, 3, False),
    ("london_open", "Europe/London", 8, 0, 2, 3, True),
)
# Os momentos da tabela: (nome, fuso, hora, minuto, só dias úteis)
MOMENTS = (
    ("daily", "UTC", 0, 0, False),
    ("ny_open", "America/New_York", 9, 30, True),
    ("ny_close", "America/New_York", 16, 0, True),
)


def _instants(zone: ZoneInfo, hour: int, minute: int, weekdays: bool, start_ms: int, end_ms: int) -> np.ndarray:
    """Cada vez que o momento acontece no período (ms UTC)."""
    day = zoned(start_ms, zone).date() - timedelta(days=1)
    result = []
    while True:
        moment = datetime(day.year, day.month, day.day, hour, minute, tzinfo=zone)
        ms = int(moment.timestamp() * 1000)
        if ms >= end_ms:
            break
        if ms >= start_ms and (not weekdays or moment.weekday() < 5):
            result.append(ms)
        day += timedelta(days=1)
    return np.asarray(result, np.int64)


def _around(trades: list[Trade], name: str, zone: str, hour: int, minute: int, before: int, after: int,
            weekdays: bool, instants: np.ndarray) -> dict:
    """Os trades pela hora de entrada face ao momento mais perto (de `-before` a `after` horas)."""
    buckets: dict[int, list[Trade]] = {offset: [] for offset in range(-before, after + 1)}
    for trade in trades:
        at = int(np.searchsorted(instants, trade.entry_time + before * HOUR_MS, side="right")) - 1
        if at < 0:
            continue
        offset = (trade.entry_time - int(instants[at])) // HOUR_MS
        if -before <= offset <= after:
            buckets[int(offset)].append(trade)
    return {
        "moment": name,
        "zone": zone,
        "hour": hour,
        "minute": minute,
        "bars": [
            {"offset": offset, "n": len(own), "pnl": mean_pnl(own)} for offset, own in buckets.items()
        ],
    }


def _lisbon(instants: np.ndarray) -> list[str]:
    """As horas de Lisboa do momento, sem repetir (a de inverno primeiro)."""
    seen: dict[str, int] = {}
    for ms in instants:
        moment = zoned(int(ms), ZONE)
        label = f"{moment.hour:02d}:{moment.minute:02d}"
        offset = int(moment.utcoffset().total_seconds())
        seen.setdefault(label, offset)
    return [label for label, _ in sorted(seen.items(), key=lambda item: item[1])]


def session_moments_block(trades: list[Trade], minutes: Candles, start_ms: int) -> dict:
    """O bloco gravado em `SimulationRun.sessionMoments`."""
    done = closed(trades)
    end_ms = int(minutes.time[-1]) + 60_000
    charts = []
    for name, zone, hour, minute, before, after, weekdays in AROUND:
        tz = UTC if zone == "UTC" else ZoneInfo(zone)
        # Um dia antes e depois do período, para os trades perto das pontas
        instants = _instants(tz, hour, minute, weekdays, start_ms - 86_400_000, end_ms + 86_400_000)
        charts.append(_around(done, name, zone, hour, minute, before, after, weekdays, instants))
    ordered = sorted(trades, key=lambda trade: trade.entry_time)
    moments = []
    for name, zone, hour, minute, weekdays in MOMENTS:
        tz = UTC if zone == "UTC" else ZoneInfo(zone)
        instants = _instants(tz, hour, minute, weekdays, start_ms, end_ms)
        held, _ = covering(ordered, instants)
        _, passed = covering(done, instants)
        own = [trade for trade, flag in zip(done, passed) if flag]
        moments.append({
            "moment": name,
            "lisbon": _lisbon(instants),
            "count": len(instants),
            "held": int(held.sum()),
            "pct": float(held.sum() / len(instants) * 100) if len(instants) else None,
            "pnl": money(own),
            "n": len(own),
        })
    return {"total": len(done), "charts": charts, "moments": moments}
