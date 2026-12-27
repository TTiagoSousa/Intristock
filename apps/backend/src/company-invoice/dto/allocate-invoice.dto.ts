import { IsNumber, IsPositive, IsUUID } from 'class-validator';

// Quanto deste pagamento liquida a fatura, na moeda da fatura. Se já havia, passa a este valor.
export class AllocateInvoiceDto {
  @IsUUID()
  paymentId: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount: number;
}

// Uma linha do «Liquida faturas» do formulário de um pagamento
export class PaymentInvoiceAllocationDto {
  @IsUUID()
  invoiceId: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount: number;
}
