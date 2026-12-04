import type { AoiGeometry } from '../types/aoi';

/** A problem with an uploaded file, with a message written for the person who uploaded it. */
export class UploadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UploadError';
  }
}

export interface AoiUpload {
  geometry: AoiGeometry;
  /** Things the user should know, e.g. an assumed coordinate system. */
  warnings: string[];
}
