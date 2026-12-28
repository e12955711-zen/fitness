import React, { useEffect, useState } from 'react';

export interface DecimalInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    'type' | 'value' | 'onChange' | 'defaultValue'
  > {
  value: number | null | undefined;
  onValueChange: (value: number | null) => void;
  maxDecimals?: number;
  maxValue?: number;
}

function formatNumberDraft(value: number | null | undefined, maxDecimals: number): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '';
  const factor = 10 ** maxDecimals;
  return String(Math.round(value * factor) / factor);
}

/**
 * 支援最多 N 位小數（預設 3 位）的數值輸入框：
 * - 手機端呼叫 decimal 數字鍵盤（inputMode="decimal"）
 * - 編輯期間保留使用者草稿字串，避免輸入 "7."、"7.0"、"7.05" 時小數點或尾隨零被即時吃掉
 * - 自動阻擋超過 maxDecimals 位數與負號，並相容全形小數點／逗號
 */
export const DecimalInput: React.FC<DecimalInputProps> = ({
  value,
  onValueChange,
  maxDecimals = 3,
  maxValue,
  onFocus,
  onBlur,
  ...rest
}) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => formatNumberDraft(value, maxDecimals));

  useEffect(() => {
    if (!focused) {
      setDraft(formatNumberDraft(value, maxDecimals));
    }
  }, [value, focused, maxDecimals]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const normalized = e.target.value.replace(/[．,，]/g, '.').trim();
    if (normalized === '') {
      setDraft('');
      onValueChange(null);
      return;
    }

    const pattern =
      maxDecimals > 0 ? new RegExp(`^\\d*(?:\\.\\d{0,${maxDecimals}})?$`) : /^\d*$/;
    if (!pattern.test(normalized)) {
      return;
    }

    setDraft(normalized);

    if (normalized === '.') {
      return;
    }

    const parsed = Number(normalized);
    if (!Number.isNaN(parsed)) {
      if (maxValue !== undefined && parsed > maxValue) {
        return;
      }
      onValueChange(parsed);
    }
  };

  return (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={draft}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        setDraft(formatNumberDraft(value, maxDecimals));
        onBlur?.(e);
      }}
      onChange={handleChange}
    />
  );
};
