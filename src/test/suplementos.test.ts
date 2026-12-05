import { expect, test } from "vitest";
import { detalleSuplemento, linksSuplemento, separarSuplementos, urlSuplemento } from "../constants/suplementos";

const tienda = "https://www.vitaminshoppeparaguay.com.py/products/";

test.each([
  ["Ashwagandha", [["Ashwagandha", "ashwagandha-extract-60-capsulas"]]],
  ["Ashwagandha + Complejo B + Omega-3", [
    ["Ashwagandha", "ashwagandha-extract-60-capsulas"],
    ["Complejo B", "complejo-b-bioactivo-coenzimas-activas-60-capsulas-vegetales"],
    ["Omega-3", "omega-3-fish-oil-1000-mg-300-200-epa-dha-60-capsulas-blandas"],
  ]],
  ["Omega-3 (EPA/DHA)", [["Omega-3 (EPA/DHA)", "omega-3-fish-oil-1000-mg-300-200-epa-dha-60-capsulas-blandas"]]],
  ["Coenzima Q10", [["Coenzima Q10", "coq-10-100-mg-30-capsulas-blandas"]]],
  ["CoQ10", [["CoQ10", "coq-10-100-mg-30-capsulas-blandas"]]],
  ["Melatonina", []],
  ["Cardiosmile + CoQ10", [["CoQ10", "coq-10-100-mg-30-capsulas-blandas"]]],
  [" Aminoácidos + AMINOACIDOS ", [["Aminoácidos", "superior-amino-2222-160-tabletas"]]],
  ["CoQ10 + Coenzima Q10", [["CoQ10", "coq-10-100-mg-30-capsulas-blandas"]]],
] satisfies [string, [string, string][]][])("resuelve los enlaces de %s", (entrada, productos) => {
  expect(linksSuplemento(entrada)).toEqual(productos.map(([nombre, ruta]) => ({ nombre, url: tienda + ruta })));
});

const datos = { dosis: "1", horario: "Mañana", beneficio: "x" };

test("separa las combinaciones conservando los datos de cada suplemento", () => {
  expect(separarSuplementos([{ ...datos, nombre: "Complejo B + Ashwagandha" }])).toEqual([
    { ...datos, nombre: "Complejo B" },
    { ...datos, nombre: "Ashwagandha" },
  ]);
});

test("conserva un suplemento individual y descarta partes vacías", () => {
  const suplemento = { ...datos, nombre: "Ashwagandha" };
  expect(separarSuplementos([suplemento])).toEqual([suplemento]);
  expect(separarSuplementos([{ ...datos, nombre: "+ Ashwagandha + " }])).toEqual([suplemento]);
});

test("devuelve la URL de compra solo cuando hay un producto asociado", () => {
  expect(urlSuplemento("Ashwagandha")).toBe(tienda + "ashwagandha-extract-60-capsulas");
  expect(urlSuplemento("Melatonina")).toBeUndefined();
});

test("reparte la dosis de cada suplemento en las combinaciones (día 12)", () => {
  const dia12 = [
    { nombre: "Ashwagandha + Complejo B", dosis: "300mg + 1 cápsula", horario: "Mañana", beneficio: "x" },
    { nombre: "Magnesio Glicinato + Melatonina", dosis: "400mg + 1-2mg", horario: "Noche", beneficio: "y" },
  ];
  expect(separarSuplementos(dia12).map((s) => [s.nombre, detalleSuplemento(s)])).toEqual([
    ["Ashwagandha", "300mg · Mañana"],
    ["Complejo B", "1 cápsula · Mañana"],
    ["Magnesio Glicinato", "400mg · Noche"],
    ["Melatonina", "1-2mg · Noche"],
  ]);
});

test("una dosis sin '+' vale para cada suplemento y se quita el 'c/u'", () => {
  expect(separarSuplementos([{ ...datos, nombre: "Complejo B + Ashwagandha", dosis: "1 cápsula c/u" }]).map((s) => s.dosis))
    .toEqual(["1 cápsula", "1 cápsula"]);
});

test("si la dosis no se puede repartir, no muestra una equivocada", () => {
  const [a, b] = separarSuplementos([{ ...datos, nombre: "A + B", dosis: "1 + 2 + 3" }]);
  expect([a.dosis, b.dosis]).toEqual(["", ""]);
  expect(detalleSuplemento(a)).toBe("Mañana");
});
