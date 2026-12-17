import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsOptional } from 'class-validator';
import { PLATFORM_TYPES, PlatformType } from './create-platform.dto';

/** `GET /platform?type=bank,broker`: só as desses tipos (sem ele, todas). */
export class FindPlatformsQueryDto {
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string'
      ? value
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
      : value,
  )
  @IsArray()
  @ArrayMaxSize(PLATFORM_TYPES.length)
  @IsIn(PLATFORM_TYPES, { each: true })
  type?: PlatformType[];
}
