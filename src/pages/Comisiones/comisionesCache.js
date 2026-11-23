// Sólo memoria de esta pestaña: sin TTL, localStorage ni datos persistentes.
export function createQueryCache({ load, scope }) {
  const responses = new Map();
  const pending = new Map();
  const updates = new Map();
  let currentScope;
  let generation = 0;

  function synchronize() {
    const next = scope();
    if (next !== currentScope) {
      currentScope = next;
      generation += 1;
      responses.clear(); pending.clear(); updates.clear();
    }
    return next;
  }

  function copy(value) { return structuredClone(value); }

  return {
    peek(key) {
      return synchronize() != null && responses.has(key) ? copy(responses.get(key)) : undefined;
    },
    entries() {
      return synchronize() != null ? copy([...responses.entries()]) : [];
    },
    get(key) {
      const owner = synchronize();
      if (owner != null && responses.has(key)) return Promise.resolve(copy(responses.get(key)));
      if (pending.has(key)) return pending.get(key).then(copy);
      const started = generation;
      const request = Promise.resolve().then(() => load(key)).then(value => {
        synchronize();
        let result = copy(value);
        if (generation === started) {
          for (const update of updates.values()) result = update(result);
          if (owner != null) responses.set(key, copy(result));
        }
        return result;
      }).finally(() => {
        if (pending.get(key) === request) pending.delete(key);
      });
      pending.set(key, request);
      return request.then(copy);
    },
    update(id, update) {
      if (synchronize() == null) return;
      updates.set(id, update);
      for (const [key, value] of responses) responses.set(key, update(copy(value)));
    },
  };
}

export function updateSavedOperation(data, saved) {
  if (!data || typeof data !== "object" || !saved.operacion?.clave || saved.operacion.id == null || saved.version_registro == null) return data;
  const { operacion, calculo: _calculo, ...registro } = saved;
  const operation = { ...operacion, version_registro_guardada: saved.version_registro };
  const matches = row => row?.id === operation.id || (row?.agencia_factura != null &&
    row?.agencia_factura === saved.agencia_factura &&
    row?.id_factura === saved.id_factura &&
    row?.id_registro_inventario === saved.id_registro_inventario
  );
  const replace = row => {
    if (!matches(row)) return row;
    const version = row.version_registro_guardada ?? row.version_registro ?? 0;
    if (version > saved.version_registro) return row;
    return row.clave ? operation : { ...row, ...registro };
  };
  if (data.clave && matches(data)) {
    const replaced = replace(data);
    return replaced === data ? data : { ...replaced, registro_guardado: registro };
  }
  return Array.isArray(data.results) ? { ...data, results: data.results.map(replace) } : data;
}
