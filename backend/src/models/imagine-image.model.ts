import type { ImagineImageSize } from '../types/imagine';

export interface ImagineImage {
  id: string;
  prompt: string;
  promptVisual: string;
  textoInspirador: string;
  imageUrl: string | null;
  imageBase64?: string | null;
  size: ImagineImageSize;
  createdAt: Date;
  updatedAt: Date;
}
