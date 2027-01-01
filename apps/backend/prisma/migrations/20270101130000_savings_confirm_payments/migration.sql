-- As contas poupança podem pedir a confirmação de cada pagamento de juros
ALTER TABLE "PersonalSavingsPlan" ADD COLUMN "confirmPayments" BOOLEAN NOT NULL DEFAULT false;
