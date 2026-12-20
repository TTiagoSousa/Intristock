"""O relatório de uma simulação: cada bloco calculado aqui e gravado numa coluna JSONB
da `SimulationRun`; o ecrã só o desenha. Corre no fim de cada simulação (não no teste
ao vivo)."""

from .hour_by_entry import hour_by_entry_block
from .hour_entry import hour_entry_block
from .hour_exit import hour_exit_block
from .hour_map import hour_map_block
from .hour_night import hour_night_block
from .hour_ranking import hour_ranking_block
from .hour_seasonality import hour_seasonality_block
from .hour_weekday import hour_weekday_block
from .overview import overview_block, risk_r
from .session_liquidity import session_liquidity_block
from .session_moments import session_moments_block
from .session_rules import session_rules
from .session_weekend import session_weekend_block
from .session_work import session_work_block
from .session_world import session_world_block

__all__ = [
    "hour_by_entry_block",
    "hour_entry_block",
    "hour_exit_block",
    "hour_map_block",
    "hour_night_block",
    "hour_ranking_block",
    "hour_seasonality_block",
    "hour_weekday_block",
    "overview_block",
    "risk_r",
    "session_liquidity_block",
    "session_moments_block",
    "session_rules",
    "session_weekend_block",
    "session_work_block",
    "session_world_block",
]
