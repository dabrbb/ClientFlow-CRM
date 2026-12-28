import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DealsRepository, DealStageStats } from './deals.repository';
import { DealStage, Prisma } from '@prisma/client';
import type { JwtPayload } from 'src/auth/interfaces/jwt-payload.interface';
import { managerScope } from 'src/common/access/manager-scope';
import { ClientsService } from 'src/clients/clients.service';
import { DealResponseDto } from './dto/deal-response.dto';
import { CreateDealDto } from './dto/create-deal.dto';
import { UpdateDealDto } from './dto/update-deal.dto';
import { parseOptionalDateOnly } from './date-only';
import { canChangeStage, stagesThatCanMoveTo } from './deal-stage';

const forbiddenMove = (from: DealStage, to: DealStage): ConflictException =>
  new ConflictException(`A ${from} deal cannot move to ${to}: WON and LOST are final stages`);

@Injectable()
export class DealsService {
  constructor(
    private readonly dealsRepository: DealsRepository,
    private readonly clientsService: ClientsService,
  ) {}

  // A deal belongs to a client, so only someone who may see that client may add a deal to it.
  async createDeal(dto: CreateDealDto, actor: JwtPayload): Promise<DealResponseDto> {
    await this.clientsService.getClientForActor(dto.clientId, actor);

    const deal = await this.dealsRepository.create({
      title: dto.title,
      value: dto.value,
      stage: dto.stage,
      expectedCloseDate: parseOptionalDateOnly(dto.expectedCloseDate),
      client: { connect: { id: dto.clientId } },
    });

    return new DealResponseDto(deal);
  }

  // A deal the actor may not see is reported as missing, so its existence is not revealed.
  async getDealForActor(id: number, actor: JwtPayload): Promise<DealResponseDto> {
    const deal = await this.dealsRepository.findById(id, managerScope(actor));

    if (!deal) {
      throw new NotFoundException('Deal not found');
    }

    return new DealResponseDto(deal);
  }

  // Deal counts and value sums per stage over the deals the actor may see, for the dashboard.
  async getStageStats(actor: JwtPayload): Promise<DealStageStats[]> {
    return this.dealsRepository.statsByStage({ managerId: managerScope(actor) });
  }

  async getAllDeals(actor: JwtPayload): Promise<DealResponseDto[]> {
    const deals = await this.dealsRepository.findAll({ managerId: managerScope(actor) });

    return deals.map((deal) => new DealResponseDto(deal));
  }

  async updateDeal(id: number, dto: UpdateDealDto, actor: JwtPayload): Promise<DealResponseDto> {
    const current = await this.getDealForActor(id, actor);

    if (dto.stage !== undefined && !canChangeStage(current.stage, dto.stage)) {
      throw forbiddenMove(current.stage, dto.stage);
    }

    const data: Prisma.DealUpdateManyMutationInput = {
      ...dto,
      expectedCloseDate: parseOptionalDateOnly(dto.expectedCloseDate),
    };

    if (dto.stage === undefined) {
      return new DealResponseDto(await this.dealsRepository.update(id, data));
    }

    const deal = await this.dealsRepository.updateFromStages(
      id,
      data,
      stagesThatCanMoveTo(dto.stage),
    );

    // Someone closed the deal after it was read above. Nothing was saved; read it again, so the
    // answer names the stage it is in now.
    if (!deal) {
      throw forbiddenMove((await this.getDealForActor(id, actor)).stage, dto.stage);
    }

    return new DealResponseDto(deal);
  }
}
