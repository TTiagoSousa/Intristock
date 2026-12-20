"""Horários → Noite: os trades fechados que passam a noite contra os outros.

Passa a noite um trade que esteve aberto nalgum momento entre as 00h e as 07h de Lisboa (um
aberto nessas horas também). Os cartões comparam os dois grupos (quantos, a expectancy em R,
a duração em velas) e contam os stops de madrugada (00h–06h) dos que passam a noite. A tabela
divide-os pela hora a que abriram (`BANDS`) e o gráfico conta os stops de madrugada de cada
hora. O ecrã só desenha.
"""

from datetime import datetime, timedelta

from ..engine.models import Trade
from .hours_common import (
    EARLY_LAST_HOUR,
    ZONE,
    closed,
    expectancy_r,
    is_early_stop,
    local,
    mean_bars,
    win_rate,
)

DAY_MS = 86_400_000
# A noite: das 00h às 07h (exclusive)
NIGHT_END_HOUR = 7
# As faixas da hora de abertura: (primeira hora, hora a seguir à última)
BANDS = ((18, 20), (20, 22), (22, 24), (0, NIGHT_END_HOUR))


def passes_night(trade: Trade) -> bool:
    if trade.exit_time - trade.entry_time >= DAY_MS:
        return True
    day = local(trade.entry_time).date()
    while True:
        midnight = int(datetime(day.year, day.month, day.day, tzinfo=ZONE).timestamp() * 1000)
        if midnight > trade.exit_time:
            return False
        morning = int(datetime(day.year, day.month, day.day, NIGHT_END_HOUR, tzinfo=ZONE).timestamp() * 1000)
        if trade.entry_time < morning and trade.exit_time > midnight:
            return True
        day += timedelta(days=1)


def _group(trades: list[Trade]) -> dict:
    return {"n": len(trades), "r": expectancy_r(trades), "bars": mean_bars(trades)}


def _band(first: int, after: int, trades: list[Trade]) -> dict:
    opened = [trade for trade in trades if first <= local(trade.entry_time).hour < after]
    night = [trade for trade in opened if passes_night(trade)]
    return {
        "from": first,
        "to": after % 24,
        "n": len(opened),
        "nightPct": len(night) / len(opened) * 100 if opened else None,
        "win": win_rate(night),
        "r": expectancy_r(night),
        "earlyStops": sum(is_early_stop(trade) for trade in night),
    }


def hour_night_block(trades: list[Trade]) -> dict:
    """O bloco gravado em `SimulationRun.hourNight`."""
    done = closed(trades)
    night = [trade for trade in done if passes_night(trade)]
    others = [trade for trade in done if not passes_night(trade)]
    early = [trade for trade in night if is_early_stop(trade)]
    by_hour = [0] * (EARLY_LAST_HOUR + 1)
    for trade in early:
        by_hour[local(trade.exit_time).hour] += 1
    return {
        "total": len(done),
        "nightEndHour": NIGHT_END_HOUR,
        "earlyLastHour": EARLY_LAST_HOUR,
        "night": _group(night) | {"pct": len(night) / len(done) * 100 if done else None, "earlyStops": len(early)},
        "others": _group(others),
        "bands": [_band(first, after, done) for first, after in BANDS],
        "earlyStopsByHour": [{"hour": hour, "n": count} for hour, count in enumerate(by_hour)],
    }
