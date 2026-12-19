import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { buildPdfReportHtml, PdfReportInput } from './pdfReportHtml';

export type {
  PdfIngredientInput,
  PdfReportInput,
  PdfRoutineInput,
  PdfZoneInput,
} from './pdfReportHtml';
export { buildPdfReportHtml, escapeHtml } from './pdfReportHtml';

export async function generateAndSharePdfReport(input: PdfReportInput): Promise<{
  mode: 'shared' | 'printed';
  uri?: string;
}> {
  const html = buildPdfReportHtml(input);

  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return { mode: 'printed' };
  }

  const { uri } = await Print.printToFileAsync({ html });
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('PDF sharing is not available on this device.');
  }

  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    dialogTitle: 'Share GwangLab Skin Report',
  });
  return { mode: 'shared', uri };
}
