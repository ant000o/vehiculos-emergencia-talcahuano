import { useNavigate } from 'react-router-dom';
import type { AlertaMantencion } from '../services/estadisticas';

interface Props {
  alertas: AlertaMantencion[];
  /** Si es true, cada alerta muestra el botón que lleva a registrar la mantención (requiere mantenciones.create). */
  puedeRegistrar?: boolean;
  /** Si es true, muestra la compañía de cada vehículo (útil para vistas con alcance global, ej. Comandante). */
  mostrarCompania?: boolean;
}

/**
 * Alertas de mantención preventiva (ciclo de 10.000 km).
 * Para quien puede crear mantenciones, cada alerta lleva directo al formulario
 * con el vehículo precargado: /mantenciones?vehiculo=<id>.
 */
export function AlertasMantencion({ alertas, puedeRegistrar = false, mostrarCompania = false }: Props) {
  const navigate = useNavigate();

  if (alertas.length === 0) return null;

  return (
    <div
      data-testid="alertas-mantencion"
      style={{
        backgroundColor: '#fffbeb',
        border: '1px solid #fef3c7',
        borderLeft: '4px solid #f59e0b',
        borderRadius: 'var(--radius-sm)',
        padding: '14px 18px',
        marginBottom: 'var(--space-6)',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span style={{ fontSize: '1.25rem' }}>⚠️</span>
        <strong style={{ color: '#92400e', fontSize: '0.9375rem' }}>
          Alertas de Mantenimiento Preventivo
        </strong>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        {alertas.map((a) => {
          const critica = a.nivel_alerta === 'critica';
          return (
            <span
              key={a.id_vehiculo}
              style={{
                backgroundColor: critica ? 'rgba(239, 68, 68, 0.12)' : 'rgba(245, 158, 11, 0.12)',
                color: critica ? '#b91c1c' : '#92400e',
                border: `1px solid ${critica ? 'rgba(239, 68, 68, 0.25)' : 'rgba(245, 158, 11, 0.25)'}`,
                padding: '5px 12px',
                borderRadius: '999px',
                fontSize: '0.8125rem',
                fontWeight: 500,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <span>
                {mostrarCompania && a.compania ? <em>[{a.compania}] </em> : null}
                <strong>{a.patente}</strong> ({a.marca} {a.modelo}): {a.motivo_alerta} — Kilometros:{' '}
                {Number(a.kilometraje).toLocaleString('es-CL')} km
              </span>
              {puedeRegistrar && (
                <button
                  type="button"
                  onClick={() => navigate(`/mantenciones?vehiculo=${a.id_vehiculo}`)}
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    color: 'var(--color-white)',
                    backgroundColor: 'var(--color-navy-900)',
                    border: 'none',
                    borderRadius: '999px',
                    padding: '3px 10px',
                    cursor: 'pointer',
                  }}
                >
                  Registrar mantención
                </button>
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}
