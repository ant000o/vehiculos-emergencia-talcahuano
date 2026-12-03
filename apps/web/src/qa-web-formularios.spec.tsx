// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LoginPage } from './pages/login/LoginPage';
import { VehiculoForm } from './pages/vehiculos/VehiculoForm';
import { DescontarRepuestoForm } from './pages/mantenciones/DescontarRepuestoForm';
import { AuthContext } from './context/auth-context';
import * as mantencionesService from './services/mantenciones';
import * as inventarioService from './services/inventario';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

afterEach(() => {
  cleanup();
});

function renderWithAuth(ui: React.ReactElement, overrides: Record<string, any> = {}) {
  const defaultValue = {
    user: { id: 1, rol: 'administrador', id_compania: 1, permisos: [], alcances: {} },
    isAuthenticated: true,
    isLoading: false,
    error: null,
    login: vi.fn(),
    logout: vi.fn(),
    tienePermiso: vi.fn(() => true),
    hasPermission: vi.fn(() => true),
    getScope: vi.fn(() => 'GLOBAL'),
    refrescarSesion: vi.fn(),
    ...overrides,
  };
  return render(
    <AuthContext.Provider value={defaultValue as any}>
      <MemoryRouter>{ui}</MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('QA Frontend - Formulario de Inicio de Sesión (LoginPage.tsx)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('QA-FE-01: Muestra errores de validación cuando se envía vacío', () => {
    renderWithAuth(<LoginPage />, { user: null, isAuthenticated: false });
    fireEvent.click(screen.getByRole('button', { name: /ingresar/i }));

    expect(screen.getByText('Ingresa tu correo institucional.')).toBeTruthy();
    expect(screen.getByText('Ingresa tu contraseña.')).toBeTruthy();
  });

  it('QA-FE-02: Valida formato de correo inválido y longitud mínima de contraseña (8 caracteres)', () => {
    renderWithAuth(<LoginPage />, { user: null, isAuthenticated: false });

    fireEvent.change(screen.getByLabelText(/correo institucional/i), {
      target: { value: 'correo-sin-arroba' },
    });
    fireEvent.change(screen.getByLabelText(/contraseña/i), {
      target: { value: '1234567' },
    });
    fireEvent.click(screen.getByRole('button', { name: /ingresar/i }));

    expect(screen.getByText('Ingresa un correo válido.')).toBeTruthy();
    expect(screen.getByText('La contraseña debe tener al menos 8 caracteres.')).toBeTruthy();
  });

  it('QA-FE-03: Ejecuta login válido y redirige a / tras autenticación exitosa', async () => {
    const loginMock = vi.fn().mockResolvedValue(undefined);
    renderWithAuth(<LoginPage />, { user: null, isAuthenticated: false, login: loginMock });

    fireEvent.change(screen.getByLabelText(/correo institucional/i), {
      target: { value: 'capitan@bomberos-talcahuano.cl' },
    });
    fireEvent.change(screen.getByLabelText(/contraseña/i), {
      target: { value: 'ClaveSegura2026' },
    });
    fireEvent.click(screen.getByRole('button', { name: /ingresar/i }));

    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledWith({
        email: 'capitan@bomberos-talcahuano.cl',
        password: 'ClaveSegura2026',
      });
      expect(mockNavigate).toHaveBeenCalledWith('/');
    });
  });

  it('QA-FE-04: Renderiza alerta accesible role="alert" cuando AuthContext expone error de credenciales', () => {
    renderWithAuth(<LoginPage />, {
      user: null,
      isAuthenticated: false,
      error: 'Credenciales inválidas',
    });

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('Credenciales inválidas');
  });
});

describe('QA Frontend - Formulario de Vehículos (VehiculoForm.tsx)', () => {
  const companiasMock = [
    { id_compania: 1, nombre: 'Primera Compañía', numero_compania: 1 },
    { id_compania: 2, nombre: 'Segunda Compañía', numero_compania: 2 },
  ];
  const tiposMock = [{ id_tipo_vehiculo: 1, nombre_tipo: 'bomba', descripcion: 'Carro Bomba' }];

  it('QA-FE-05: Bloquea creación si faltan patente, marca o modelo', () => {
    const onSubmit = vi.fn();
    renderWithAuth(
      <VehiculoForm
        companias={companiasMock}
        tiposVehiculo={tiposMock}
        isSaving={false}
        serverError={null}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /guardar/i }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Ingresa la patente.')).toBeTruthy();
    expect(screen.getByText('Ingresa la marca.')).toBeTruthy();
    expect(screen.getByText('Ingresa el modelo.')).toBeTruthy();
  });

  it('QA-FE-06: Valida límites de año (< 1950) y kilometraje negativo', () => {
    const onSubmit = vi.fn();
    renderWithAuth(
      <VehiculoForm
        companias={companiasMock}
        tiposVehiculo={tiposMock}
        isSaving={false}
        serverError={null}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText(/patente/i), { target: { value: 'th1001' } });
    fireEvent.change(screen.getByLabelText(/marca/i), { target: { value: 'Renault' } });
    fireEvent.change(screen.getByLabelText(/modelo/i), { target: { value: 'Midlum' } });
    fireEvent.change(screen.getByLabelText(/año/i), { target: { value: '1940' } });
    fireEvent.change(screen.getByLabelText(/kilometraje/i), { target: { value: '-50' } });

    fireEvent.click(screen.getByRole('button', { name: /guardar/i }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(/El año debe estar entre 1950/i)).toBeTruthy();
    expect(screen.getByText('El kilometraje no puede ser negativo.')).toBeTruthy();
  });

  it('QA-FE-07: En modo edición precarga datos del vehículo e impide retroceder kilometraje actual', () => {
    const onSubmit = vi.fn();
    const vehiculoExistente = {
      id_vehiculo: 10,
      patente: 'TH-1001',
      nomenclatura: 'B-1',
      marca: 'Renault',
      modelo: 'Midlum 270',
      anio: 2020,
      kilometraje: 48200,
      estado_operativo: 'operativo' as const,
      id_compania: 1,
      id_tipo_vehiculo: 1,
    };

    renderWithAuth(
      <VehiculoForm
        vehiculoExistente={vehiculoExistente}
        companias={companiasMock}
        tiposVehiculo={tiposMock}
        isSaving={false}
        serverError={null}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );

    const patenteInput = screen.getByLabelText(/patente/i) as HTMLInputElement;
    expect(patenteInput.value).toBe('TH-1001');

    fireEvent.change(screen.getByLabelText(/kilometraje/i), { target: { value: '45000' } });
    fireEvent.click(screen.getByRole('button', { name: /guardar/i }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('El kilometraje no puede disminuir respecto al actual.')).toBeTruthy();
  });

  it('QA-FE-08: Normaliza patente y nomenclatura a mayúsculas al enviar datos válidos', () => {
    const onSubmit = vi.fn();
    renderWithAuth(
      <VehiculoForm
        companias={companiasMock}
        tiposVehiculo={tiposMock}
        isSaving={false}
        serverError={null}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText(/patente/i), { target: { value: 'ab1234' } });
    fireEvent.change(screen.getByLabelText(/nomenclatura/i), { target: { value: 'b-1' } });
    fireEvent.change(screen.getByLabelText(/marca/i), { target: { value: 'Scania' } });
    fireEvent.change(screen.getByLabelText(/modelo/i), { target: { value: 'P360' } });
    fireEvent.change(screen.getByLabelText(/kilometraje/i), { target: { value: '12500' } });

    fireEvent.click(screen.getByRole('button', { name: /guardar/i }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        patente: 'AB1234',
        nomenclatura: 'B-1',
        marca: 'Scania',
        modelo: 'P360',
        kilometraje: 12500,
      }),
    );
  });
});

describe('QA Frontend - Descuento de Repuestos en Mantención (DescontarRepuestoForm.tsx)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('QA-FE-09: Valida stock máximo disponible y calcula costo total (mano de obra + repuestos)', async () => {
    vi.spyOn(mantencionesService, 'listarMantenciones').mockResolvedValue([
      {
        id_mantencion: 5,
        tipo_mantencion: 'preventiva',
        estado_mantencion: 'en_proceso',
        costo_mano_obra: 50000,
        vehiculo: { patente: 'TH-1001' },
      } as any,
    ]);
    vi.spyOn(inventarioService, 'listarArticulos').mockResolvedValue([
      {
        id_articulo: 2,
        nombre_articulo: 'Filtro de Aceite Motor',
        stock_actual: 4,
        costo_unitario_actual: 15000,
      } as any,
    ]);
    vi.spyOn(inventarioService, 'listarDetallesMantencion').mockResolvedValue([
      {
        id_detalle: 99,
        id_mantencion: 5,
        id_articulo: 2,
        cantidad: 2,
        costo_unitario_historico: 15000,
        articulo: { nombre_articulo: 'Filtro de Aceite Motor' },
      } as any,
    ]);

    render(<DescontarRepuestoForm />);

    await waitFor(() => {
      expect(screen.getByLabelText(/mantención/i)).toBeTruthy();
    });

    // Verifica cálculo de total: 50.000 mano de obra + (2 * 15.000) repuestos = 80.000
    expect(screen.getByText(/80\.000/)).toBeTruthy();

    // Intentar descontar 10 unidades cuando stock_actual = 4
    fireEvent.change(screen.getByLabelText(/cantidad/i), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: /descontar repuesto/i }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Solo hay 4 unidades en stock.');
  });

  it('QA-FE-10: Muestra mensaje de error controlado si falla la carga inicial desde API', async () => {
    vi.spyOn(mantencionesService, 'listarMantenciones').mockRejectedValue(
      new Error('Error de conexión con servidor'),
    );
    vi.spyOn(inventarioService, 'listarArticulos').mockResolvedValue([]);
    vi.spyOn(inventarioService, 'listarDetallesMantencion').mockResolvedValue([]);

    render(<DescontarRepuestoForm />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Error de conexión con servidor');
  });
});
