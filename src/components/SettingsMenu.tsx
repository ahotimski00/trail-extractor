import { useState } from 'react';
import '@esri/calcite-components/components/calcite-action';
import '@esri/calcite-components/components/calcite-button';
import '@esri/calcite-components/components/calcite-input-text';
import '@esri/calcite-components/components/calcite-label';
import '@esri/calcite-components/components/calcite-popover';
import '@esri/calcite-components/components/calcite-radio-button';
import '@esri/calcite-components/components/calcite-radio-button-group';
import { OVERPASS_SERVERS } from '../config';

interface SettingsMenuProps {
  overpassUrl: string;
  onOverpassUrlChange: (url: string) => void;
}

const CUSTOM = 'custom';

const isHttpUrl = (value: string) => {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

/** Small settings popover: which Overpass server to query. */
export function SettingsMenu({ overpassUrl, onOverpassUrlChange }: SettingsMenuProps) {
  const known = OVERPASS_SERVERS.some((s) => s.url === overpassUrl);
  const [choice, setChoice] = useState(known ? overpassUrl : CUSTOM);
  const [custom, setCustom] = useState(known ? '' : overpassUrl);
  const customValid = isHttpUrl(custom);

  return (
    <>
      <calcite-action id="settings-action" icon="gear" text="Settings" label="Settings" />
      <calcite-popover
        referenceElement="settings-action"
        label="Settings"
        heading="Settings"
        closable
        placement="bottom-end"
      >
        <div className="settings-body">
          <calcite-label>
            Overpass server
            <calcite-radio-button-group
              name="overpass-server"
              layout="vertical"
              oncalciteRadioButtonGroupChange={(event) => {
                const value = event.target.selectedItem?.value as string | undefined;
                if (!value) return;
                setChoice(value);
                if (value !== CUSTOM) onOverpassUrlChange(value);
                else if (customValid) onOverpassUrlChange(custom);
              }}
            >
              {OVERPASS_SERVERS.map((server) => (
                <calcite-label layout="inline" key={server.url}>
                  <calcite-radio-button value={server.url} checked={choice === server.url} />
                  {server.label}
                </calcite-label>
              ))}
              <calcite-label layout="inline">
                <calcite-radio-button value={CUSTOM} checked={choice === CUSTOM} />
                Custom URL
              </calcite-label>
            </calcite-radio-button-group>
          </calcite-label>
          {choice === CUSTOM && (
            <calcite-label>
              Interpreter URL
              <calcite-input-text
                value={custom}
                placeholder="https://example.org/api/interpreter"
                status={custom && !customValid ? 'invalid' : 'idle'}
                validationMessage={custom && !customValid ? 'Enter an http or https URL' : ''}
                oncalciteInputTextChange={(event) => {
                  const value = event.target.value.trim();
                  setCustom(value);
                  if (isHttpUrl(value)) onOverpassUrlChange(value);
                }}
              />
            </calcite-label>
          )}
          <p className="hint">
            Searches use one request at a time. Public servers are run by volunteers; please keep
            areas reasonable.
          </p>
        </div>
      </calcite-popover>
    </>
  );
}
