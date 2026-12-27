import { isAppleMobile } from './device';

export type ExportResult = 'fait' | 'annule' | 'refuse';

/**
 * Donne un fichier à l'utilisatrice. Sur iPhone, la feuille de partage permet de choisir
 * « Enregistrer dans Fichiers ». Ailleurs, le fichier est simplement téléchargé.
 */
export async function exportFile(name: string, text: string): Promise<ExportResult> {
  const file = new File([text], name, { type: 'application/json' });
  if (!isAppleMobile || !navigator.canShare?.({ files: [file] })) {
    downloadFile(name, text);
    return 'fait';
  }
  try {
    await navigator.share({ files: [file] });
    return 'fait';
  } catch (error) {
    return error instanceof DOMException && error.name === 'AbortError' ? 'annule' : 'refuse';
  }
}

export function downloadFile(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
