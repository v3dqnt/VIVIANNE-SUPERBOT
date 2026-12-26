import { requireOptionalNativeModule } from 'expo';

/** Android's own PDF renderer. `null` where there is none, such as in a browser. */
export const pdfPages = requireOptionalNativeModule<{
  /** Height divided by width of every page. It fails for a file with a password. */
  shapes(uri: string): Promise<number[]>;
  draw(uri: string, page: number, width: number, into: string): Promise<void>;
}>('PdfPages');
