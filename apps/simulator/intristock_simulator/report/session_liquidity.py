"""Sessões e gaps → Liquidez: o volume do mercado por hora de Lisboa contra os trades da
estratégia, e o spread e o slippage estimados por hora e por sessão.

Sem livro de ordens, o spread e o slippage estimam-se das velas de 1 minuto: o spread pelo
estimador de Corwin e Schultz (2012), das máximas e mínimas de dois minutos seguidos (os
negativos contam 0), e o slippage como metade da amplitude do minuto (máxima − mínima) sobre
a abertura: o que custa entrar num ponto qualquer do minuto. O volume de cada hora é um índice
(100 = a média por minuto de todas as horas). As sessões são as da Hora de entrada (horas
fixas de Lisboa). Os trades contam-se pela hora de entrada. O ecrã só desenha.
"""

import math

import numpy as np

from ..engine.models import Trade
from ..market.candles import Candles
from .hour_entry import SESSIONS
from .hours_common import ZONE, closed, local
from .sessions_common import zone_fields

K = 3 - 2 * math.sqrt(2)


def _spread(high: np.ndarray, low: np.ndarray, times: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """O spread de Corwin–Schultz de cada par de minutos seguidos, em %, e onde vale (os dois
    minutos existem e têm máxima e mínima)."""
    with np.errstate(divide="ignore", invalid="ignore"):
        first = np.log(high[:-1] / low[:-1]) ** 2
        second = np.log(high[1:] / low[1:]) ** 2
        beta = first + second
        gamma = np.log(np.maximum(high[:-1], high[1:]) / np.minimum(low[:-1], low[1:])) ** 2
        alpha = (np.sqrt(2 * beta) - np.sqrt(beta)) / K - np.sqrt(gamma / K)
        spread = 2 * (np.exp(alpha) - 1) / (1 + np.exp(alpha)) * 100
    valid = (np.diff(times) == 60_000) & np.isfinite(spread) & (low[:-1] > 0) & (low[1:] > 0)
    return np.maximum(spread, 0), valid


def _mean(values: np.ndarray, mask: np.ndarray) -> float | None:
    chosen = values[mask]
    return float(chosen.mean()) if len(chosen) else None


def session_liquidity_block(trades: list[Trade], minutes: Candles, start_ms: int) -> dict:
    """O bloco gravado em `SimulationRun.sessionLiquidity`."""
    done = closed(trades)
    first = int(np.searchsorted(minutes.time, start_ms, side="left"))
    times = np.asarray(minutes.time[first:], np.int64)
    high = np.asarray(minutes.high[first:], float)
    low = np.asarray(minutes.low[first:], float)
    opens = np.asarray(minutes.open[first:], float)
    volume = np.asarray(minutes.volume[first:], float)
    hour_of, _, _ = zone_fields(times, ZONE)

    spread, valid = _spread(high, low, times)
    pair_hour = hour_of[:-1]
    with np.errstate(divide="ignore", invalid="ignore"):
        slippage = np.where(opens > 0, (high - low) / 2 / opens * 100, np.nan)
    slip_ok = np.isfinite(slippage)
    overall = float(volume.mean()) if len(volume) else 0.0
    entries = [local(trade.entry_time).hour for trade in done]

    def volume_index(mask: np.ndarray) -> float | None:
        return float(volume[mask].mean()) / overall * 100 if overall > 0 and mask.any() else None

    hours = []
    for hour in range(24):
        here = hour_of == hour
        hours.append({
            "hour": hour,
            "volume": volume_index(here),
            "spread": _mean(spread, valid & (pair_hour == hour)),
            "slippage": _mean(slippage, slip_ok & here),
            "trades": sum(value == hour for value in entries),
        })
    sessions = []
    for name, first_hour, last_hour in SESSIONS:
        here = (hour_of >= first_hour) & (hour_of <= last_hour)
        pair_here = (pair_hour >= first_hour) & (pair_hour <= last_hour)
        index = volume_index(here)
        sessions.append({
            "session": name,
            "from": first_hour,
            "to": last_hour,
            "volumeVsMean": index - 100 if index is not None else None,
            "spread": _mean(spread, valid & pair_here),
            "slippage": _mean(slippage, slip_ok & here),
            "trades": sum(first_hour <= value <= last_hour for value in entries),
        })
    return {
        "total": len(done),
        "spread": _mean(spread, valid),
        "slippage": _mean(slippage, slip_ok),
        "hours": hours,
        "sessions": sessions,
    }
