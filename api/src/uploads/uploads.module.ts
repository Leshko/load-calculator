import { randomBytes } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Module,
  NotFoundException,
  Param,
  Post,
  StreamableFile,
} from '@nestjs/common';
import { z } from 'zod';
import { Public } from '../common/auth.js';
import { UPLOAD_DIR } from '../config.js';

const MAX_BYTES = 6 * 1024 * 1024;
const uploadSchema = z.object({ dataUrl: z.string().max(MAX_BYTES * 1.4) });
const fileName = z.string().regex(/^[a-f0-9]{32}\.(jpg|png|webp)$/);

/** Works out the real image type from the first bytes, whatever the sender claimed. */
function sniff(bytes: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (
    bytes
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  )
    return 'png';
  if (
    bytes.subarray(0, 4).toString('latin1') === 'RIFF' &&
    bytes.subarray(8, 12).toString('latin1') === 'WEBP'
  )
    return 'webp';
  return null;
}

const MIME = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
} as const;

/** Photos: workout pictures, profile pictures, progress pictures. The app shrinks them before sending. */
@Controller('uploads')
export class UploadsController {
  @Post()
  async upload(
    @Body({ schema: uploadSchema }) body: z.infer<typeof uploadSchema>,
  ) {
    const match = /^data:image\/[a-z+]+;base64,(.+)$/s.exec(body.dataUrl);
    if (!match) throw new BadRequestException('That is not a picture');
    const bytes = Buffer.from(match[1], 'base64');
    if (bytes.length > MAX_BYTES)
      throw new BadRequestException('That picture is too big');
    const ext = sniff(bytes);
    if (!ext) throw new BadRequestException('Use a JPEG, PNG or WebP picture');
    const name = `${randomBytes(16).toString('hex')}.${ext}`;
    await writeFile(join(UPLOAD_DIR, name), bytes);
    return { url: `/api/uploads/${name}` };
  }

  // Pictures load in <img> tags, which cannot send a login token. The long random name is the key.
  @Public()
  @Get(':name')
  @Header('Cache-Control', 'public, max-age=31536000, immutable')
  @Header('X-Content-Type-Options', 'nosniff')
  get(@Param('name', { schema: fileName }) name: string): StreamableFile {
    const path = join(UPLOAD_DIR, name);
    if (!existsSync(path)) throw new NotFoundException('Picture not found');
    const ext = name.split('.')[1] as keyof typeof MIME;
    return new StreamableFile(createReadStream(path), { type: MIME[ext] });
  }
}

@Module({ controllers: [UploadsController] })
export class UploadsModule {}
