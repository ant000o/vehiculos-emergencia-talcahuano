// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './context/useAuth';
import { AuthContext } from './context/auth-context';
import { VehiculosPage } from './pages/vehiculos/VehiculosPage';
import { DashboardPage } from './pages/DashboardPage';
import { apiClient } from './services/apiClient';
import * as authService from './services/auth';
import * as vehiculosService from './services/vehiculos';
import * as estadisticasService from './services/estadisticas';

vi.mock('react-chartjs-2', () => ({
  Pie: () => <div data-testid="chart-pie-mock" />,
  Doughnut: () => <div data-testid="chart-doughnut-mock" />,
  Bar: () => <div data-testid="chart-bar-mock" />,
}));

afterEach(() => {
  cleanup();
});

function ProbeAuth() {
  const { user, hasPermission, getScope, tienePermiso } = useAuth();
  if (!user) return <div>Sin usuario</div>;
  return (
    <div>
      <span data-testid="scope-vehiculos">{getScope('vehiculos')}</span>
      <span data-testid="scope-despachos">{getScope('despachos')}</span>
      <span data-testid="perm-mant-create">{String(hasPermission('mantenciones', 'create'))}</span>
      <span data-testid="perm-desp-view">{String(hasPermission('despachos', 'view'))}</span>
      <span data-testid="perm-legacy">{String(tienePermiso('vehiculos.create'))}</span>
    </div>
  );
}

describe('QA Frontend - Motor de Permisos y Alcances (AuthContext.tsx)', () => {
  beforeEach(() => {
    const store: Record<string, string> = {};
    Object.defineProperty(window, 'localStorage', {
      value: {
        getItem: (k: string) => store[k] ?? null,
        setItem: (k: string, v: string) => { store[k] = String(v); },
        removeItem: (k: string) => { delete store[k]; },
        clear: () => { Object.keys(store).forEach((k) => delete store[k]); },
      },
      writable: true,
    });
    vi.restoreAllMocks();
  });

  it('QA-FE-11: Evalúa permisos granulares, bloqueo de alcance NONE y aliases legacy', async () => {
    vi.spyOn(authService, 'obtenerUsuarioActual').mockResolvedValue({
      id: 18,
      nombre: 'Pedro',
      apellidos: 'Mecánico',
      email: 'mecanico@bomberos.cl',
      rol: 'mecanico',
      id_rol: 6,
      id_compania: 1,
      permisos: ['mantenciones.create', 'vehiculo.gestionar'],
      alcances: { vehiculos: 'COMPANY', despachos: 'NONE' },
    } as any);

    render(
      <AuthProvider>
        <ProbeAuth />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('scope-vehiculos').textContent).toBe('COMPANY');
    });

    expect(screen.getByTestId('scope-despachos').textContent).toBe('NONE');
    expect(screen.getByTestId('perm-mant-create').textContent).toBe('true');
    expect(screen.getByTestId('perm-desp-view').textContent).toBe('false');
    expect(screen.getByTestId('perm-legacy').textContent).toBe('true');
  });
});

describe('QA Frontend - Flota y Filtrado Reactivo (VehiculosPage.tsx)', () => {
  const flotaMock = [
    {
      id_vehiculo: 1,
      patente: 'TH-1001',
      nomenclatura: 'B-1',
      marca: 'Renault',
      modelo: 'Midlum 270',
      anio: 2020,
      kilometraje: 48200,
      estado_operativo: 'operativo',
      id_compania: 1,
    },
    {
      id_vehiculo: 2,
      patente: 'TH-2002',
      nomenclatura: 'Q-2',
      marca: 'Mercedes-Benz',
      modelo: 'Atego 1629',
      anio: 2019,
      kilometraje: 41200,
      estado_operativo: 'en_mantencion',
      id_compania: 2,
    },
  ];

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(vehiculosService, 'listarVehiculos').mockResolvedValue(flotaMock as any);
    vi.spyOn(vehiculosService, 'listarCompanias').mockResolvedValue([
      { id_compania: 1, nombre: 'Primera Compañía', numero_compania: 1 },
      { id_compania: 2, nombre: 'Segunda Compañía', numero_compania: 2 },
    ] as any);
    vi.spyOn(vehiculosService, 'listarTiposVehiculo').mockResolvedValue([]);
  });

  it('QA-FE-12: Filtra vehículos instantáneamente por texto y estado para rol GLOBAL', async () => {
    render(
      <AuthContext.Provider
        value={{
          user: { id: 1, rol: 'administrador', id_compania: 1 },
          hasPermission: () => true,
          getScope: () => 'GLOBAL',
        } as any}
      >
        <MemoryRouter>
          <VehiculosPage />
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    await waitFor(() => {
      expect(screen.getByText(/TH-1001/)).toBeTruthy();
      expect(screen.getByText(/TH-2002/)).toBeTruthy();
    });

    // Filtrar por texto (marca)
    fireEvent.change(
      screen.getByPlaceholderText(/buscar por patente, nomenclatura, marca o modelo/i),
      { target: { value: 'renault' } },
    );

    expect(screen.getByText(/TH-1001/)).toBeTruthy();
    expect(screen.queryByText(/TH-2002/)).toBeNull();
  });

  it('QA-FE-13: Aísla flota por compañía y oculta botón crear cuando alcance es COMPANY sin permiso create', async () => {
    render(
      <AuthContext.Provider
        value={{
          user: { id: 5, rol: 'bombero', id_compania: 1, compania: 'Primera Compañía' },
          hasPermission: (_mod: string, acc: string) => acc === 'view',
          getScope: () => 'COMPANY',
        } as any}
      >
        <MemoryRouter>
          <VehiculosPage />
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    await waitFor(() => {
      expect(screen.getByText(/TH-1001/)).toBeTruthy();
    });

    // Vehículo de compañía 2 no debe aparecer aunque la API mock lo devuelva
    expect(screen.queryByText(/TH-2002/)).toBeNull();
    expect(screen.queryByRole('button', { name: /\+ nuevo vehículo/i })).toBeNull();
  });
});

describe('QA Frontend - Dashboard KPI y Manejo de Errores HTTP (DashboardPage.tsx & apiClient.ts)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('QA-FE-14: Renderiza alertas preventivas de mantenimiento y tablas KPI para Administrador', async () => {
    vi.spyOn(estadisticasService, 'obtenerDashboard').mockResolvedValue({
      flota: [{ estado: 'operativo', total: 4 }],
    } as any);
    vi.spyOn(estadisticasService, 'obtenerMantencionesPorMes').mockResolvedValue([]);
    vi.spyOn(estadisticasService, 'obtenerVehiculosMasMantenidos').mockResolvedValue([
      {
        id_vehiculo: 1,
        patente: 'TH-2002',
        marca: 'Mercedes-Benz',
        modelo: 'Atego',
        total_mantenciones: 2,
        costo_total: 180000,
      },
    ] as any);
    vi.spyOn(estadisticasService, 'obtenerTiemposReparacion').mockResolvedValue([]);
    vi.spyOn(estadisticasService, 'obtenerAlertasMantencion').mockResolvedValue([
      {
        id_vehiculo: 1,
        patente: 'TH-3001',
        marca: 'Renault',
        modelo: 'Camiva',
        kilometraje: 59800,
        motivo_alerta: 'Próxima mantención en 200 km',
        nivel_alerta: 'critica',
      },
    ] as any);

    render(
      <AuthContext.Provider
        value={{
          user: { id: 1, rol: 'administrador' },
          tienePermiso: () => true,
          hasPermission: () => true,
          getScope: () => 'GLOBAL',
        } as any}
      >
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Alertas de Mantenimiento Preventivo/i)).toBeTruthy();
      expect(screen.getByText(/TH-3001/)).toBeTruthy();
      expect(screen.getByText(/180\.000/)).toBeTruthy();
    });
  });

  it('QA-FE-15: apiClient concatena múltiples errores de class-validator en respuestas HTTP 400', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({
        message: ['patente must be shorter than or equal to 10 characters', 'anio must not be less than 1950'],
      }),
    } as Response);

    await expect(apiClient.post('/vehiculos', {})).rejects.toThrow(
      'patente must be shorter than or equal to 10 characters anio must not be less than 1950',
    );
  });
});
