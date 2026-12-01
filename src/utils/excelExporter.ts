// src/utils/excelExporter.ts

import { Filesystem, Directory } from '@capacitor/filesystem';
import { Capacitor } from '@capacitor/core';
import { FileOpener } from '@capacitor-community/file-opener';
import { showSuccessNotification, showErrorNotification } from 'src/utils/notifications';

interface ExportParams<T extends Record<string, unknown>> {
  data: T[];
  fileName: string;
  worksheetName?: string;
}

/**
 * Función reutilizable para exportar un array de datos a Excel (.xlsx).
 * Carga SheetJS (xlsx) de forma diferida (lazy import) para ahorrar ancho de banda
 * y memoria durante el inicio de la aplicación.
 */
export async function exportToExcel<T extends Record<string, unknown>>({
  data,
  fileName,
  worksheetName = 'Reporte',
}: ExportParams<T>): Promise<void> {
  if (!data || data.length === 0) {
    showErrorNotification('No hay datos para exportar.');
    return;
  }

  if (!fileName.endsWith('.xlsx')) {
    fileName += '.xlsx';
  }

  const { utils, write, writeFile } = await import('xlsx');

  const worksheet = utils.json_to_sheet(data);
  const workbook = utils.book_new();
  utils.book_append_sheet(workbook, worksheet, worksheetName);

  if (Capacitor.getPlatform() === 'web') {
    writeFile(workbook, fileName);
    showSuccessNotification('Reporte exportado con éxito.');
    return;
  }

  // Móvil (Capacitor Android/iOS)
  try {
    const excelBuffer: Uint8Array = write(workbook, {
      bookType: 'xlsx',
      type: 'array',
    });

    const bytes = new Uint8Array(excelBuffer);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    const base64 = btoa(binary);

    try {
      await Filesystem.requestPermissions();
    } catch (err) {
      console.error('Error solicitando permisos:', err);
      showErrorNotification('Error solicitando permisos de almacenamiento.');
      return;
    }

    const directories = [Directory.Documents, Directory.External, Directory.Data];
    let saved = false;
    let savedFile = null;

    for (const dir of directories) {
      try {
        savedFile = await Filesystem.writeFile({
          path: fileName,
          data: base64,
          directory: dir,
        });
        showSuccessNotification(`Reporte exportado con éxito en ${dir}`);
        saved = true;
        break;
      } catch (err) {
        console.error(`No se pudo guardar en ${dir}:`, err);
      }
    }

    if (savedFile) {
      try {
        await FileOpener.open({
          filePath: savedFile.uri,
          contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        });
      } catch (err) {
        console.error('Error al abrir archivo:', err);
        showErrorNotification(
          'Archivo guardado, pero no se pudo abrir automáticamente. Instala una app compatible con Excel.',
        );
      }
    }

    if (!saved) {
      showErrorNotification('No se pudo guardar el reporte en ningún directorio disponible.');
    }
  } catch (err) {
    console.error('Error exportando Excel en móvil:', err);
    showErrorNotification('Error al exportar el archivo Excel.');
  }
}
