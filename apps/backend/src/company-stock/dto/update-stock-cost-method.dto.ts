import { IsIn } from 'class-validator';
import {
  STOCK_COST_METHODS,
  StockCostMethod,
} from '../helpers/stockOutflowUnitCost';

/** O método de custeio do stock da empresa: o médio ponderado móvel ou o FIFO. */
export class UpdateStockCostMethodDto {
  @IsIn(STOCK_COST_METHODS)
  method: StockCostMethod;
}
