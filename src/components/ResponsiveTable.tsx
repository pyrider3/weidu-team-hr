import { useId, type ReactNode } from 'react';

interface ResponsiveTableProps {
  caption: string;
  headers: string[];
  children: ReactNode;
  empty?: boolean;
  emptyText?: string;
}

export function ResponsiveTable({
  caption,
  headers,
  children,
  empty = false,
  emptyText = '暂无记录'
}: ResponsiveTableProps) {
  const captionId = useId();

  return (
    <div tabIndex={0} role="region" aria-labelledby={captionId} className="table-wrapper">
      <table className="wd-table">
        <caption id={captionId}>{caption}</caption>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h} scope="col">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {empty ? (
            <tr>
              <td colSpan={headers.length} style={{ textAlign: 'center', color: 'var(--wd-ink-muted)', padding: '28px 16px' }}>
                {emptyText}
              </td>
            </tr>
          ) : (
            children
          )}
        </tbody>
      </table>
    </div>
  );
}
