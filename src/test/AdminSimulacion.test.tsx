import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { AxiosError, AxiosHeaders } from "axios";
import { beforeEach, expect, test, vi } from "vitest";
import AdminSimulacion from "../app/AdminSimulacion";
import { adminService } from "../services/admin.service";
import type { SimulacionVista } from "../types/api.types";

vi.mock("../services/admin.service", () => ({ adminService: { getSimulacion: vi.fn(), accionSimulacion: vi.fn() } }));

// Las pantallas del paciente se prueban por separado; acá solo importa el flujo de la simulación.
const { stub } = vi.hoisted(() => ({
  stub: (nombre: string) => ({ simulacion }: any) => (
    <div>
      {simulacion.barra}
      <p>{nombre} día {simulacion.diaActual ?? simulacion.leccion?.dia_actual}</p>
      <button onClick={simulacion.onContinuar}>continuar {nombre}</button>
    </div>
  ),
}));
vi.mock("../app/BloqueIntro", () => ({ default: stub("intro") }));
vi.mock("../app/Lectura", () => ({ default: stub("lección") }));
vi.mock("../app/BloqueCierre", () => ({ default: stub("cierre") }));

const leccion = { dia_actual: 0, titulo: "T", tipo: "leccion", emociones_objetivo: [], respuesta_tipo: "abierta", campos_respuesta: [], datos_leccion: {} as any };
const vista = (dia: number, version: number, extra: Partial<SimulacionVista> = {}): SimulacionVista => ({
  simulacion: true, dia_actual: dia, version, cabecera: null, conclusion: null, contenido_especial: null, leccion, ...extra,
});

const renderizar = () => render(<MemoryRouter><AdminSimulacion /></MemoryRouter>);

beforeEach(() => vi.clearAllMocks());

test("con cabecera empieza en la introducción y continúa a la lección", async () => {
  vi.mocked(adminService.getSimulacion).mockResolvedValue(vista(1, 0, { cabecera: "Bloque 1" }));
  const user = userEvent.setup();
  renderizar();
  expect(await screen.findByText("intro día 1")).toBeVisible();
  expect(screen.getByText("Día 1 de 30")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "continuar intro" }));
  expect(screen.getByText("lección día 1")).toBeVisible();
});

test("Siguiente envía la versión actual y muestra el nuevo día", async () => {
  vi.mocked(adminService.getSimulacion).mockResolvedValue(vista(4, 3));
  vi.mocked(adminService.accionSimulacion).mockResolvedValue(vista(5, 4));
  const user = userEvent.setup();
  renderizar();
  await screen.findByText("lección día 4");
  await user.click(screen.getByRole("button", { name: /Siguiente/ }));
  expect(adminService.accionSimulacion).toHaveBeenCalledWith("avanzar", 3);
  expect(await screen.findByText("lección día 5")).toBeVisible();
});

test("si la versión cambió (409) recarga la simulación", async () => {
  vi.mocked(adminService.getSimulacion).mockResolvedValueOnce(vista(2, 1)).mockResolvedValueOnce(vista(7, 9));
  const conflicto = new AxiosError("409", "ERR_BAD_REQUEST", undefined, undefined, {
    status: 409, statusText: "Conflict", data: { error: "La simulación cambió" }, headers: {}, config: { headers: new AxiosHeaders() },
  });
  vi.mocked(adminService.accionSimulacion).mockRejectedValue(conflicto);
  const user = userEvent.setup();
  renderizar();
  await screen.findByText("lección día 2");
  await user.click(screen.getByRole("button", { name: /Siguiente/ }));
  expect(await screen.findByText("lección día 7")).toBeVisible();
  expect(adminService.getSimulacion).toHaveBeenCalledTimes(2);
});

test("en un cierre de bloque la lección pasa al cierre y el cierre avanza de día", async () => {
  vi.mocked(adminService.getSimulacion).mockResolvedValue(vista(10, 0, { conclusion: "Conclusión bloque 2" }));
  vi.mocked(adminService.accionSimulacion).mockResolvedValue(vista(11, 1, { cabecera: "Bloque 3" }));
  const user = userEvent.setup();
  renderizar();
  await user.click(await screen.findByRole("button", { name: "continuar lección" }));
  expect(screen.getByText("cierre día 10")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "continuar cierre" }));
  await waitFor(() => expect(adminService.accionSimulacion).toHaveBeenCalledWith("avanzar", 0));
  expect(await screen.findByText("intro día 11")).toBeVisible();
});

test("Anterior y Día 1 están deshabilitados en el día 1", async () => {
  vi.mocked(adminService.getSimulacion).mockResolvedValue(vista(1, 0));
  renderizar();
  await screen.findByText("lección día 1");
  expect(screen.getByRole("button", { name: /Anterior/ })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Volver al día 1" })).toBeDisabled();
});
