"""O que as sub-abas das Sessões e gaps partilham: as horas de cada vela noutro fuso (vistas
uma vez por hora UTC, não por minuto), as velas de 1 hora feitas dos minutos e os trades que
passam por um instante."""

from dataclasses import dataclass
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

import numpy as np

from ..engine.models import Trade
from ..market.candles import Candles

HOUR_MS = 3_600_000
DAY_MS = 86_400_000
UTC = ZoneInfo("UTC")


def zoned(ms: int, zone: ZoneInfo) -> datetime:
    return datetime.fromtimestamp(ms / 1000, tz=timezone.utc).astimezone(zone)


def zone_fields(times: np.ndarray, zone: ZoneInfo) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Para cada instante (ms UTC): a hora, o minuto da hora e o dia da semana (0 = segunda) no
    fuso. Os fusos mudam à hora certa (ou à meia hora), por isso basta ver cada hora UTC uma vez."""
    times = np.asarray(times, np.int64)
    if not len(times):
        empty = np.empty(0, np.int64)
        return empty, empty, empty
    hours, inverse = np.unique(times // HOUR_MS, return_inverse=True)
    hour = np.empty(len(hours), np.int64)
    shift = np.empty(len(hours), np.int64)
    weekday = np.empty(len(hours), np.int64)
    for index, value in enumerate(hours):
        moment = zoned(int(value) * HOUR_MS, zone)
        hour[index] = moment.hour
        shift[index] = moment.minute
        weekday[index] = moment.weekday()
    minute = (times % HOUR_MS) // 60_000 + shift[inverse]
    # Um fuso de meia hora pode passar à hora seguinte (e ao dia seguinte)
    over = minute >= 60
    local_hour = (hour[inverse] + over) % 24
    local_day = (weekday[inverse] + (over & (hour[inverse] == 23))) % 7
    return local_hour, minute % 60, local_day


@dataclass
class Hourly:
    """As velas de 1 hora UTC feitas dos minutos (só as horas com minutos)."""

    time: np.ndarray
    open: np.ndarray
    close: np.ndarray
    volume: np.ndarray
    minutes: np.ndarray  # quantos minutos com velas


def hourly(minutes: Candles, start_ms: int) -> Hourly:
    """As horas a partir do início da simulação (sem o aquecimento)."""
    first = int(np.searchsorted(minutes.time, start_ms, side="left"))
    times = np.asarray(minutes.time[first:], np.int64)
    if not len(times):
        empty = np.empty(0)
        return Hourly(np.empty(0, np.int64), empty, empty, empty, np.empty(0, np.int64))
    buckets = times // HOUR_MS
    starts = np.flatnonzero(np.r_[True, buckets[1:] != buckets[:-1]])
    ends = np.r_[starts[1:], len(times)] - 1
    return Hourly(
        time=buckets[starts] * HOUR_MS,
        open=np.asarray(minutes.open[first:], float)[starts],
        close=np.asarray(minutes.close[first:], float)[ends],
        volume=np.add.reduceat(np.asarray(minutes.volume[first:], float), starts),
        minutes=ends - starts + 1,
    )


def hour_change(candles: Hourly) -> np.ndarray:
    """A variação de cada hora em %, do primeiro preço ao último."""
    with np.errstate(divide="ignore", invalid="ignore"):
        return np.where(candles.open > 0, (candles.close / candles.open - 1) * 100, np.nan)


def covering(trades: list[Trade], moments: np.ndarray) -> tuple[np.ndarray, list[bool]]:
    """Em cada instante, se havia uma posição aberta (entrou antes e saiu depois), e em cada
    trade, se passou por algum dos instantes."""
    moments = np.asarray(moments, np.int64)
    marks = np.zeros(len(moments) + 1, np.int64)
    passed = []
    for trade in trades:
        first = int(np.searchsorted(moments, trade.entry_time, side="right"))
        last = int(np.searchsorted(moments, trade.exit_time, side="left"))
        passed.append(last > first)
        if last > first:
            marks[first] += 1
            marks[last] -= 1
    return np.cumsum(marks)[: len(moments)] > 0, passed


def money(trades: list[Trade]) -> float | None:
    return float(sum(trade.pnl for trade in trades)) if trades else None


def mean_pnl(trades: list[Trade]) -> float | None:
    return float(sum(trade.pnl for trade in trades) / len(trades)) if trades else None


def stops(trades: list[Trade]) -> int:
    return sum(trade.exit_reason == "stop_loss" for trade in trades)
