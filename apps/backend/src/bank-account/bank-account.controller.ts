import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { BankAccountService } from './bank-account.service';
import { CreateBankAccountDto } from './dto/create-bank-account.dto';
import { UpdateBankAccountDto } from './dto/update-bank-account.dto';
import { JwtUserAuthGuard } from 'src/auth-user/guards/jwt-user-auth.guard';
import { JwtUserPayload } from 'src/auth-user/jwt-payload.interface';

@Controller('bank-account')
@UseGuards(JwtUserAuthGuard)
export class BankAccountController {
  constructor(private readonly bankAccountService: BankAccountService) {}

  @Post()
  create(@Req() req: Request & { user: JwtUserPayload }, @Body() dto: CreateBankAccountDto) {
    return this.bankAccountService.create(req.user.id, dto);
  }

  @Get()
  findAll(@Req() req: Request & { user: JwtUserPayload }) {
    return this.bankAccountService.findAll(req.user.id);
  }

  @Patch(':id')
  update(
    @Req() req: Request & { user: JwtUserPayload },
    @Param('id', ParseUUIDPipe) bankAccountId: string,
    @Body() dto: UpdateBankAccountDto,
  ) {
    return this.bankAccountService.update(req.user.id, bankAccountId, dto);
  }

  // Só sem registos; com eles fecha-se (`status: inactive`)
  @Delete(':id')
  remove(@Req() req: Request & { user: JwtUserPayload }, @Param('id', ParseUUIDPipe) bankAccountId: string) {
    return this.bankAccountService.remove(req.user.id, bankAccountId);
  }
}
