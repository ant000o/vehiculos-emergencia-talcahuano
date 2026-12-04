import { useEffect, useState } from 'react';
import { ExportarGastosCSV } from '../components/ExportarGastosCSV';
import { AlertasMantencion } from '../components/AlertasMantencion';
import { useAuth } from '../context/useAuth';
import {
  obtenerDashboard,
  obtenerMantencionesPorMes,
  obtenerVehiculosMasMantenidos,
  obtenerTiemposReparacion,
  obtenerAlertasMantencion,
  type ResumenDashboard,
  type MantencionPorMes,
  type VehiculoMasMantenido,
  type TiempoReparacion,
  type AlertaMantencion,
} from '../services/estadisticas';

import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
} from 'chart.js';
import { Bar, Pie } from 'react-chartjs-2';
import './dashboard.css';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend, ArcElement);

const MESES_NOMBRES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

export function DashboardPage() {
  const { user, tienePermiso, hasPermission, getScope } = useAuth();

  const [dashboard, setDashboard] = useState<ResumenDashboard | null>(null);
  const [meses, setMeses] = useState<MantencionPorMes[]>([]);
  const [vehiculos, setVehiculos] = useState<VehiculoMasMantenido[]>([]);
  const [tiempos, setTiempos] = useState<TiempoReparacion[]>([]);
  const [alertas, setAlertas] = useState<AlertaMantencion[]>([]);

  useEffect(() => {
    Promise.all([
      obtenerDashboard(),
      obtenerMantencionesPorMes(),
      obtenerVehiculosMasMantenidos(),
      obtenerTiemposReparacion().catch(() => []),
      obtenerAlertasMantencion().catch(() => []),
    ])
      .then(([d, m, v, t, a]) => {
        setDashboard(d);
        setMeses(m);
        setVehiculos([...v].sort((a, b) => Number(b.costo_total) - Number(a.costo_total)));
        setTiempos(t);
        setAlertas(a);
      })
      .catch(console.error);
  }, []);

  if (!user) return null;

  const userRolLower = (user.rol || '')
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const puedeVerGraficosYDetalles =
    userRolLower === 'administrador' ||
    hasPermission('dashboard', 'view') ||
    tienePermiso('dashboard.general') ||
    tienePermiso('dashboard.compania');

  const configFlota = [
    { estado: 'operativo', label: 'Operativo', color: '#16a34a' },
    { estado: 'en_mantencion', label: 'En Mantención', color: '#ea580c' },
    { estado: 'fuera_de_servicio', label: 'Fuera de Servicio', color: '#dc2626' },
  ];

  const pieFlotaData = {
    labels: configFlota.map((c) => c.label),
    datasets: [
      {
        label: 'Vehículos',
        data: configFlota.map((c) => {
          const item = dashboard?.flota?.find((f) => f.estado === c.estado);
          return item ? Number(item.total) : 0;
        }),
        backgroundColor: configFlota.map((c) => c.color),
        borderColor: '#ffffff',
        borderWidth: 2,
      },
    ],
  };

  const labelsMesRaw = Array.from(new Set(meses.map((m) => m.mes))).sort();
  const labelsMes = labelsMesRaw.map((m) => {
    const parts = m.split('-');
    if (parts.length === 2) {
      const idx = parseInt(parts[1], 10) - 1;
      return `${MESES_NOMBRES[idx] || parts[1]} ${parts[0]}`;
    }
    return m;
  });

  const barMesesData = {
    labels: labelsMes,
    datasets: [
      {
        label: 'Preventivas',
        data: labelsMesRaw.map((mes) => meses.find((m) => m.mes === mes && m.tipo === 'preventiva')?.total || 0),
        backgroundColor: '#1f3a63',
        borderRadius: 4,
      },
      {
        label: 'Correctivas',
        data: labelsMesRaw.map((mes) => meses.find((m) => m.mes === mes && m.tipo === 'correctiva')?.total || 0),
        backgroundColor: '#ea580c',
        borderRadius: 4,
      },
      {
        label: 'Revisiones',
        data: labelsMesRaw.map((mes) => meses.find((m) => m.mes === mes && m.tipo === 'revision')?.total || 0),
        backgroundColor: '#0d9488',
        borderRadius: 4,
      },
      {
        label: 'Emergencias',
        data: labelsMesRaw.map((mes) => meses.find((m) => m.mes === mes && m.tipo === 'emergencia')?.total || 0),
        backgroundColor: '#dc2626',
        borderRadius: 4,
      },
    ],
  };

  return (
    <div className="dashboard">
      <h1 className="dashboard__title">Dashboard Analítico y Reportes KPI</h1>

      {/* Alertas de Mantenimiento Preventivo (Rutina cada 10.000 km) */}
      <AlertasMantencion
        alertas={alertas}
        puedeRegistrar={hasPermission('mantenciones', 'create') || userRolLower === 'administrador'}
        mostrarCompania={!user.id_compania || getScope('dashboard') === 'GLOBAL'}
      />

      {puedeVerGraficosYDetalles && (
        <div className="dashboard__charts-grid">
          <div className="dashboard__card">
            <div className="dashboard__card-header">
              <h3 className="dashboard__card-title">Estado de la Flota</h3>
            </div>
            <div className="dashboard__chart-container" style={{ height: 260, display: 'flex', justifyContent: 'center' }}>
              <Pie
                data={pieFlotaData}
                options={{
                  maintainAspectRatio: false,
                  plugins: {
                    legend: { position: 'bottom' },
                  },
                }}
              />
            </div>
          </div>

          <div className="dashboard__card">
            <div className="dashboard__card-header">
              <h3 className="dashboard__card-title">Histórico de Mantenciones</h3>
            </div>
            <div className="dashboard__chart-container" style={{ height: 260 }}>
              <Bar
                data={barMesesData}
                options={{
                  maintainAspectRatio: false,
                  responsive: true,
                  plugins: {
                    legend: { position: 'bottom' },
                  },
                  scales: {
                    y: {
                      beginAtZero: true,
                      ticks: { stepSize: 1 },
                    },
                  },
                }}
              />
            </div>
          </div>

        </div>
      )}

      {puedeVerGraficosYDetalles && (
        <div className="dashboard__tables-grid">
          <div className="dashboard__card">
            <div className="dashboard__card-header">
              <h3 className="dashboard__card-title">Top Vehículos con Mayor Gasto de Mantención</h3>
              {(userRolLower === 'administrador' || getScope('dashboard') === 'GLOBAL') && <ExportarGastosCSV />}
            </div>

            <div className="table-responsive">
              <table className="dashboard__table">
                <thead>
                  <tr>
                    <th>Patente</th>
                    <th>Marca y Modelo</th>
                    <th>Total Mantenciones</th>
                    <th>Costo Histórico</th>
                  </tr>
                </thead>
                <tbody>
                  {vehiculos.length === 0 ? (
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'center', color: 'var(--color-ink-400)', padding: 'var(--space-6)' }}>
                        No hay registros de mantenciones con costo aún.
                      </td>
                    </tr>
                  ) : (
                    vehiculos.map((v) => (
                      <tr key={v.id_vehiculo}>
                        <td className="dashboard__table-patente">{v.patente}</td>
                        <td>
                          {v.marca} {v.modelo}
                        </td>
                        <td>{v.total_mantenciones}</td>
                        <td>
                          <strong>${Number(v.costo_total).toLocaleString('es-CL')}</strong>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="dashboard__card">
            <div className="dashboard__card-header">
              <h3 className="dashboard__card-title">Resumen de Tiempos de Reparación y Estadía en Taller</h3>
            </div>

            <div className="table-responsive">
              <table className="dashboard__table">
                <thead>
                  <tr>
                    <th>Patente</th>
                    <th>Marca y Modelo</th>
                    <th>Ingresos a Taller</th>
                    <th>Días Totales en Taller</th>
                    <th>Promedio Días / Mantención</th>
                  </tr>
                </thead>
                <tbody>
                  {tiempos.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', color: 'var(--color-ink-400)', padding: 'var(--space-6)' }}>
                        No hay registros históricos de estadía en taller aún.
                      </td>
                    </tr>
                  ) : (
                    tiempos.map((t) => (
                      <tr key={t.id_vehiculo}>
                        <td className="dashboard__table-patente">{t.patente}</td>
                        <td>
                          {t.marca} {t.modelo}
                        </td>
                        <td>{t.total_ingresos}</td>
                        <td>
                          <strong style={{ color: t.dias_en_taller > 5 ? '#b91c1c' : '#1f3a63' }}>
                            {t.dias_en_taller} días
                          </strong>
                        </td>
                        <td>{t.promedio_dias_por_mantencion} días</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}