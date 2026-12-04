import { useCallback, useState } from 'react';
import type { Dispatch } from 'react';
import type { AppAction } from './appState';

export type UploadStatus =
  | { status: 'idle' }
  | { status: 'reading'; fileName: string }
  | { status: 'error'; fileName: string; message: string };

const stripExtension = (name: string) => name.replace(/\.[^.]+$/, '');

/**
 * Parse an uploaded boundary file and set it as the AOI. Parsing code (shpjs, proj4, jszip)
 * is loaded on first use so it stays out of the initial page load.
 */
export function useAoiUpload(dispatch: Dispatch<AppAction>) {
  const [upload, setUpload] = useState<UploadStatus>({ status: 'idle' });

  const readFile = useCallback(
    async (file: File) => {
      setUpload({ status: 'reading', fileName: file.name });
      try {
        const [{ readAoiFile }, { UploadError }] = await Promise.all([
          import('../upload/readAoiFile'),
          import('../upload/UploadError'),
        ]);
        try {
          const result = await readAoiFile(file);
          dispatch({
            type: 'aoi/set',
            source: result.kind,
            name: stripExtension(file.name),
            geometry: result.geometry,
            warnings: result.warnings,
            parts: result.parts,
          });
          setUpload({ status: 'idle' });
        } catch (error) {
          const message =
            error instanceof UploadError
              ? error.message
              : 'The file could not be read. It may be damaged or in an unsupported format.';
          if (!(error instanceof UploadError)) console.error(error);
          setUpload({ status: 'error', fileName: file.name, message });
        }
      } catch (error) {
        console.error(error);
        setUpload({
          status: 'error',
          fileName: file.name,
          message: 'The file reader failed to load. Check your connection and try again.',
        });
      }
    },
    [dispatch],
  );

  const dismiss = useCallback(() => setUpload({ status: 'idle' }), []);
  return { upload, readFile, dismiss };
}
