// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { AlertasMantencion } from './components/AlertasMantencion';
import type { AlertaMantencion } from './services/estadisticas';

afterEach(() => cleanup());

const alerta: AlertaMantencion = {
  id_vehiculo: 7,
  patente: 'TH-3001',
  marca: 'Renault',
  modelo: 'Midlum',
  kilometraje: 39500,
  estado_operativo: 'operativo',
  id_compania: 2,
  compania: 'Segunda Compañía',
  ultima_mantencion: null,
  motivo_alerta: 'Proxima mantencion en 500 km (a los 40000 km)',
  nivel_alerta: 'advertencia',
};

function Destino() {
  const loc = useLocation();
  return <div data-testid="destino">{loc.pathname + loc.search}</div>;
}

function renderAlertas(props: { puedeRegistrar?: boolean; mostrarCompania?: boolean }) {
  return render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <Routes>
        <Route path="/dashboard" element={<AlertasMantencion alertas={[alerta]} {...props} />} />
        <Route path="/mantenciones" element={<Destino />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('QA Frontend - Alertas de mantención accionables', () => {
  it('QA-FE-A1: Capitán/Mecánico (puede registrar) ve el botón y navega a la ficha con el vehículo', () => {
    renderAlertas({ puedeRegistrar: true });
    fireEvent.click(screen.getByRole('button', { name: /Registrar mantención/i }));
    expect(screen.getByTestId('destino').textContent).toBe('/mantenciones?vehiculo=7');
  });

  it('QA-FE-A2: Comandante (sin permiso de crear) no ve el botón', () => {
    renderAlertas({ puedeRegistrar: false });
    expect(screen.getByText(/TH-3001/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Registrar mantención/i })).toBeNull();
  });

  it('QA-FE-A3: muestra la compañía solo cuando se pide (alcance global)', () => {
    renderAlertas({ mostrarCompania: true });
    expect(screen.getByText(/Segunda Compañía/)).toBeTruthy();
    cleanup();
    renderAlertas({ mostrarCompania: false });
    expect(screen.queryByText(/Segunda Compañía/)).toBeNull();
  });
});
