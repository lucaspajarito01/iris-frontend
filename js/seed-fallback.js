/**
 * Dataset semilla determinista idéntico a db/seed/generate-seed.mjs (SEMILLA_FIJA = 20260831).
 * Se utiliza ÚNICAMENTE cuando el evaluador activa de forma explícita el Modo Simulación Local
 * ante ausencia del servidor Express local, garantizando trazabilidad matemática sin inventar cifras.
 */

export const SEMILLA_FIJA = 20260831;

const INICIO_UTC = Date.UTC(2026, 7, 31);
const MS_HORA = 3_600_000;
const MS_DIA = 24 * MS_HORA;
const SEMANAS = 12;
const FIN_UTC = INICIO_UTC + SEMANAS * 7 * MS_DIA;
const POR_SEMANA = [10, 11, 12, 13, 12, 14, 13, 12, 13, 14, 13, 13];
const TOTAL_ABIERTOS = 45;
const HORAS_RESOLUCION = { 4: [1, 8], 3: [4, 24], 2: [12, 72], 1: [24, 168] };

const CATEGORIAS = [
  { id: 1, nombre: 'Software' },
  { id: 2, nombre: 'Hardware' },
  { id: 3, nombre: 'Conectividad' },
  { id: 4, nombre: 'Aplicaciones' },
  { id: 5, nombre: 'Servicios y accesos' },
];

const ESTADOS = [
  { id: 1, nombre: 'Abierto' },
  { id: 2, nombre: 'En progreso' },
  { id: 3, nombre: 'Resuelto' },
  { id: 4, nombre: 'Cerrado' },
];

const PRIORIDADES = [
  { id: 1, nombre: 'Baja', nivel: 1 },
  { id: 2, nombre: 'Media', nivel: 2 },
  { id: 3, nombre: 'Alta', nivel: 3 },
  { id: 4, nombre: 'Crítica', nivel: 4 },
];

const USUARIOS = [
  { id: 1, nombre: 'Marta Gómez', rol: 'jefe_soporte' },
  { id: 2, nombre: 'Ricardo Salazar', rol: 'jefe_soporte' },
  { id: 3, nombre: 'Elena Ruiz', rol: 'experto' },
  { id: 4, nombre: 'Tomás Herrera', rol: 'experto' },
  { id: 5, nombre: 'Lucía Fernández', rol: 'experto' },
  { id: 6, nombre: 'Andrés Molina', rol: 'tecnico' },
  { id: 7, nombre: 'Camila Ortega', rol: 'tecnico' },
  { id: 8, nombre: 'Diego Paredes', rol: 'tecnico' },
  { id: 9, nombre: 'Valeria Núñez', rol: 'tecnico' },
  { id: 10, nombre: 'Javier Castillo', rol: 'tecnico' },
];

const AREAS = [
  'Contabilidad', 'Ventas', 'Recursos Humanos', 'Bodega', 'Dirección', 'Compras', 'Atención al cliente',
];

const PLANTILLAS = {
  1: [
    ['Equipo en bucle de reinicio tras actualización', 'El equipo se reinicia en bucle después de instalar actualizaciones de Windows y muestra reparación automática.'],
    ['Disco C: casi lleno', 'El equipo avisa de poco espacio en disco y las aplicaciones no pueden guardar archivos.'],
    ['Antivirus eliminó un programa interno', 'El antivirus puso en cuarentena un ejecutable de uso diario y el usuario no puede abrirlo.'],
    ['Pantalla azul recurrente', 'El equipo muestra pantallas azules varias veces al día con el código IRQL_NOT_LESS_OR_EQUAL.'],
    ['Windows Update no avanza', 'La descarga de actualizaciones se queda en 0% y termina con error 0x80070002.'],
  ],
  2: [
    ['Impresora con rayas en las hojas', 'La impresora láser imprime con líneas verticales y manchas grises en todas las páginas.'],
    ['Laptop no carga batería', 'La laptop indica que está conectada pero no carga y se apaga al desconectar el cargador.'],
    ['Monitor sin señal', 'El monitor muestra "Sin señal" aunque el equipo está encendido.'],
    ['Equipo se apaga por temperatura', 'El equipo de escritorio se apaga solo tras unos minutos de uso con ventiladores al máximo.'],
    ['Disco duro con ruidos y lentitud', 'El disco hace ruidos de clic y el sistema se congela al abrir ciertos archivos.'],
  ],
  3: [
    ['Sin Internet, solo red local', 'El usuario accede a recursos internos pero no puede navegar por Internet.'],
    ['Wi-Fi se desconecta constantemente', 'La conexión inalámbrica se cae varias veces por hora y las videollamadas se cortan.'],
    ['VPN conectada sin acceso a sistemas', 'La VPN indica conectado pero no se abren la intranet ni las carpetas internas.'],
    ['Conflicto de dirección IP', 'Windows muestra un conflicto de dirección IP y la red se corta de forma intermitente.'],
    ['Puestos sin red en un mismo sector', 'Varios puestos pierden conexión al mismo tiempo y las luces del switch están apagadas.'],
  ],
  4: [
    ['Outlook desconectado del servidor', 'Outlook muestra "Desconectado" y los correos se quedan en la bandeja de salida.'],
    ['Excel se cierra al abrir un libro', 'Excel se cierra de forma inesperada al abrir libros con macros.'],
    ['Teams sin audio en reuniones', 'En las reuniones de Teams no se escucha a los participantes ni se capta el micrófono.'],
    ['ERP muy lento en cierre de mes', 'Los reportes del ERP tardan varios minutos y se agotan los tiempos de espera.'],
    ['Portal interno con error de certificado', 'El navegador advierte que la conexión no es privada al abrir el portal interno.'],
  ],
  5: [
    ['Contraseña olvidada', 'El usuario no recuerda su contraseña de dominio y no puede iniciar sesión.'],
    ['Cuenta bloqueada varias veces', 'La cuenta se bloquea repetidamente durante el día sin que el usuario se equivoque.'],
    ['Acceso denegado a carpeta compartida', 'El usuario recibe "Acceso denegado" al abrir la carpeta compartida de su área.'],
    ['Código MFA rechazado', 'El segundo factor rechaza los códigos generados por la aplicación de autenticación.'],
    ['Nuevo colaborador sin correo', 'El colaborador que ingresó hoy no tiene buzón ni licencia asignada.'],
  ],
};

const ARTICULOS_BASE = [
  { categoria: 1, titulo: 'Windows no arranca después de una actualización', problema: 'El equipo queda en bucle de reinicio tras instalar actualizaciones de Windows.', sintomas: 'Pantalla con "Preparando Reparación automática"; reinicios repetidos; error 0xc000000f.', causa: 'Archivos de arranque (BCD) dañados o actualización interrumpida por corte de energía.', solucion: 'Entrar al entorno de recuperación, ejecutar "bootrec /rebuildbcd" y "sfc /scannow"; si persiste, desinstalar la última actualización de calidad.' },
  { categoria: 1, titulo: 'Disco del sistema lleno en equipos de oficina', problema: 'La unidad C: tiene menos de 1 GB libre y el equipo se vuelve lento.', sintomas: 'Alertas de poco espacio; las aplicaciones no guardan archivos; actualizaciones fallidas.', causa: 'Acumulación de archivos temporales, copias de Outlook y carpetas de descargas sin depurar.', solucion: 'Ejecutar el Liberador de espacio, vaciar la carpeta Temp, mover archivos grandes a la unidad de red y limpiar la caché de Outlook.' },
  { categoria: 1, titulo: 'Antivirus corporativo bloquea una aplicación legítima', problema: 'El antivirus marca como amenaza un ejecutable de uso interno y lo pone en cuarentena.', sintomas: 'La aplicación desaparece o no abre; notificación de "amenaza eliminada".', causa: 'Falso positivo por heurística tras una actualización de firmas.', solucion: 'Restaurar el archivo desde cuarentena, agregar una exclusión por hash en la consola central y reportar el falso positivo al proveedor.' },
  { categoria: 1, titulo: 'Pantalla azul (BSOD) con IRQL_NOT_LESS_OR_EQUAL', problema: 'El equipo muestra pantallas azules intermitentes durante el trabajo normal.', sintomas: 'Reinicios inesperados; código de detención IRQL_NOT_LESS_OR_EQUAL; volcado de memoria generado.', causa: 'Controlador de dispositivo incompatible o memoria RAM con fallos.', solucion: 'Actualizar controladores de red y video, ejecutar el Diagnóstico de memoria de Windows y revisar el volcado con WinDbg para identificar el controlador.' },
  { categoria: 1, titulo: 'Windows Update atascado en 0%', problema: 'Las actualizaciones se quedan descargando sin avanzar.', sintomas: 'Barra de progreso en 0%; error 0x80070002 o 0x8024a105.', causa: 'Caché de SoftwareDistribution corrupta o servicio de actualización detenido.', solucion: 'Detener wuauserv y bits, renombrar C:\\Windows\\SoftwareDistribution, reiniciar los servicios y volver a buscar actualizaciones.' },
  { categoria: 1, titulo: 'Instalador MSI de contabilidad falla con error 1603', problema: 'Versión antigua del instalador del sistema contable, reemplazada por un despliegue por política de grupo.', sintomas: 'Error fatal 1603 durante la instalación manual.', causa: 'Procedimiento obsoleto: el software ahora se distribuye automáticamente.', solucion: 'Artículo retirado; consultar el procedimiento vigente de despliegue centralizado.', activo: false, verificado: true },
  { categoria: 2, titulo: 'Impresora láser imprime con manchas o líneas', problema: 'Las hojas salen con rayas verticales o manchas grises.', sintomas: 'Líneas repetidas cada cierto tramo; tóner que se corre al tocar la hoja.', causa: 'Tambor de imagen desgastado o fusor sucio.', solucion: 'Imprimir página de limpieza, reemplazar la unidad de tambor y, si persiste, solicitar cambio de fusor.' },
  { categoria: 2, titulo: 'Laptop no carga la batería', problema: 'La laptop indica "conectada, no se está cargando".', sintomas: 'Porcentaje fijo; el equipo se apaga al desconectar el cargador.', causa: 'Cargador con voltaje insuficiente, batería degradada o conector dañado.', solucion: 'Probar con un cargador conocido, ejecutar el diagnóstico de batería del fabricante y reemplazar la batería si el desgaste supera el 40%.' },
  { categoria: 2, titulo: 'Monitor sin señal de video', problema: 'El monitor muestra "Sin señal" aunque el equipo está encendido.', sintomas: 'Pantalla negra o aviso de sin señal; el indicador del equipo está encendido.', causa: 'Cable HDMI/DisplayPort suelto o defectuoso, o entrada incorrecta seleccionada.', solucion: 'Reconectar y cambiar el cable, seleccionar la entrada correcta en el monitor y probar con otro puerto de video.' },
  { categoria: 2, titulo: 'Equipo se sobrecalienta y se apaga', problema: 'El equipo de escritorio se apaga solo bajo carga.', sintomas: 'Ventiladores al máximo; apagados tras varios minutos de uso; temperatura superior a 90 °C.', causa: 'Polvo acumulado en disipador y pasta térmica reseca.', solucion: 'Limpiar ventiladores y disipador con aire comprimido, reemplazar la pasta térmica y verificar la ventilación del gabinete.' },
  { categoria: 2, titulo: 'Disco duro con sectores dañados', problema: 'El sistema se congela al leer ciertos archivos y los copia con errores.', sintomas: 'Ruidos de clic; SMART con "Reallocated sectors"; lentitud extrema.', causa: 'Falla física progresiva del disco mecánico.', solucion: 'Respaldar la información de inmediato, clonar a un SSD nuevo y retirar el disco dañado.' },
  { categoria: 2, titulo: 'Teclado externo con teclas que no responden (borrador)', problema: 'Algunas teclas no registran la pulsación en teclados USB.', sintomas: 'Teclas intermitentes; repetición de caracteres.', causa: 'Sin confirmar: se sospecha suciedad o desgaste de membrana.', solucion: 'Pendiente de validación por un experto; no usar como fuente.', activo: false, verificado: false },
  { categoria: 3, titulo: 'Sin acceso a Internet pero con red local', problema: 'El equipo accede a recursos internos pero no a Internet.', sintomas: 'Navegador sin cargar páginas; ping a la puerta de enlace correcto; ping a 8.8.8.8 falla.', causa: 'Falla en el enlace del proveedor o configuración de DNS/puerta de enlace incorrecta.', solucion: 'Verificar la puerta de enlace con ipconfig, probar DNS alternos, reiniciar el router y escalar al proveedor si el enlace está caído.' },
  { categoria: 3, titulo: 'Wi-Fi corporativo se desconecta con frecuencia', problema: 'La conexión inalámbrica se cae varias veces por hora.', sintomas: 'Icono de Wi-Fi con aviso; reconexiones constantes; videollamadas entrecortadas.', causa: 'Interferencia en el canal de 2.4 GHz o itinerancia agresiva entre puntos de acceso.', solucion: 'Migrar el equipo a la banda de 5 GHz, ajustar canales en los puntos de acceso y actualizar el controlador de la tarjeta inalámbrica.' },
  { categoria: 3, titulo: 'VPN conecta pero no llegan los recursos internos', problema: 'El cliente VPN indica "Conectado" pero no se abren sistemas internos.', sintomas: 'Tiempo de espera agotado al abrir intranet; DNS interno no resuelve.', causa: 'Ruta o DNS de la VPN no aplicados, o conflicto de subred con la red doméstica.', solucion: 'Reiniciar el cliente VPN, ejecutar "ipconfig /flushdns", verificar el servidor DNS asignado y, si hay conflicto de subred, usar el perfil alterno.' },
  { categoria: 3, titulo: 'Conflicto de dirección IP en la red', problema: 'Windows reporta "Se detectó un conflicto de dirección IP".', sintomas: 'Pérdida intermitente de conectividad en dos equipos; aviso de conflicto.', causa: 'Dirección IP estática duplicada con una asignación DHCP.', solucion: 'Identificar el equipo por MAC, liberar la IP duplicada, configurar una reserva DHCP y excluir el rango estático del alcance.' },
  { categoria: 3, titulo: 'Switch de piso con puertos sin enlace', problema: 'Un grupo de puestos pierde red al mismo tiempo.', sintomas: 'Luces de enlace apagadas; varios usuarios afectados en la misma zona.', causa: 'Falla de alimentación o puerto de enlace ascendente del switch.', solucion: 'Verificar alimentación, reemplazar el cable del enlace ascendente, reiniciar el switch y reemplazarlo si no recupera.' },
  { categoria: 3, titulo: 'Red de invitados sin segmentación (obsoleto)', problema: 'Procedimiento anterior de red de invitados antes de la creación de VLAN dedicada.', sintomas: 'No aplica a la topología actual.', causa: 'Configuración retirada.', solucion: 'Artículo retirado; usar la guía de VLAN de invitados.', activo: false, verificado: false },
  { categoria: 4, titulo: 'Outlook no sincroniza y muestra "Desconectado"', problema: 'Outlook permanece desconectado del servidor de correo.', sintomas: 'Mensaje "Desconectado" en la barra de estado; correos en bandeja de salida.', causa: 'Perfil de Outlook corrupto o archivo OST dañado.', solucion: 'Desactivar el modo sin conexión, crear un nuevo perfil de correo y recrear el archivo OST.' },
  { categoria: 4, titulo: 'Excel se cierra al abrir libros con macros', problema: 'Excel falla y se cierra al abrir libros con macros pesadas.', sintomas: 'Mensaje "Excel ha dejado de funcionar"; cierre inmediato.', causa: 'Complemento incompatible o referencia VBA rota.', solucion: 'Iniciar Excel en modo seguro, deshabilitar complementos COM, reparar Office y revisar referencias en el editor VBA.' },
  { categoria: 4, titulo: 'Teams sin audio ni micrófono en reuniones', problema: 'En las reuniones no se escucha ni se capta el micrófono.', sintomas: 'Indicador de micrófono sin actividad; Teams sin dispositivos.', causa: 'Dispositivo de audio por defecto incorrecto o permisos de privacidad bloqueados.', solucion: 'Seleccionar el dispositivo en Configuración de Teams, habilitar el acceso al micrófono en privacidad de Windows y reiniciar el servicio de audio.' },
  { categoria: 4, titulo: 'Sistema ERP lento durante el cierre mensual', problema: 'Las consultas del ERP tardan minutos al cierre de mes.', sintomas: 'Tiempos de espera en reportes; usuarios concurrentes con lentitud.', causa: 'Consultas sin índice adecuado y bloqueos por procesos batch.', solucion: 'Programar procesos batch fuera de horario, revisar el plan de ejecución de las consultas más lentas y crear los índices recomendados.' },
  { categoria: 4, titulo: 'Navegador no carga el portal interno por certificado', problema: 'El portal interno muestra "La conexión no es privada".', sintomas: 'Error NET::ERR_CERT_DATE_INVALID; sin acceso al portal.', causa: 'Certificado del servidor vencido o reloj del equipo desfasado.', solucion: 'Verificar fecha y hora del equipo; si el certificado está vencido, solicitar su renovación al administrador del servidor.' },
  { categoria: 5, titulo: 'Restablecimiento de contraseña de dominio', problema: 'El usuario olvidó su contraseña o está bloqueada.', sintomas: 'Mensaje "Usuario o contraseña incorrectos"; cuenta bloqueada tras varios intentos.', causa: 'Contraseña olvidada o caducada según la política.', solucion: 'Validar la identidad del usuario, desbloquear la cuenta en Active Directory y asignar una contraseña temporal con cambio obligatorio.' },
  { categoria: 5, titulo: 'Cuenta bloqueada repetidamente sin causa aparente', problema: 'La cuenta se bloquea varias veces al día aunque el usuario no se equivoca.', sintomas: 'Bloqueos recurrentes; eventos 4740 en el controlador de dominio.', causa: 'Sesiones antiguas, unidades de red o móviles con credenciales previas.', solucion: 'Localizar el origen del bloqueo en el evento 4740, actualizar credenciales guardadas en el administrador de credenciales y en dispositivos móviles.' },
  { categoria: 5, titulo: 'Acceso denegado a carpeta compartida de red', problema: 'El usuario no puede abrir una carpeta compartida del área.', sintomas: 'Mensaje "Acceso denegado"; la carpeta sí abre a compañeros.', causa: 'Usuario sin pertenencia al grupo de seguridad correspondiente.', solucion: 'Validar la autorización con el responsable del área, agregar al usuario al grupo y pedirle cerrar sesión y volver a entrar.' },
  { categoria: 5, titulo: 'Código de MFA no es aceptado', problema: 'El código del segundo factor es rechazado.', sintomas: 'Mensaje de código inválido; la app genera códigos pero no funcionan.', causa: 'Hora del teléfono desfasada respecto al servidor.', solucion: 'Activar la hora automática en el teléfono, sincronizar la aplicación de autenticación y, si persiste, restablecer el método de MFA.' },
  { categoria: 5, titulo: 'Alta de buzón de correo para nuevo colaborador', problema: 'El nuevo colaborador no tiene buzón ni licencia asignada.', sintomas: 'Sin acceso al correo el primer día; usuario no aparece en la lista global.', causa: 'Alta incompleta: falta licencia o sincronización de directorio.', solucion: 'Asignar la licencia, forzar la sincronización del directorio y verificar el buzón en el centro de administración.' },
];

function crearAleatorio(semilla) {
  let a = semilla >>> 0;
  const siguiente = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    siguiente,
    entero: (min, max) => min + Math.floor(siguiente() * (max - min + 1)),
    elegir: (lista) => lista[Math.floor(siguiente() * lista.length)],
    ponderado(valores, pesos) {
      const total = pesos.reduce((s, p) => s + p, 0);
      let r = siguiente() * total;
      for (let i = 0; i < valores.length; i += 1) {
        r -= pesos[i];
        if (r < 0) return valores[i];
      }
      return valores[valores.length - 1];
    },
  };
}

export function buildSeedStore(semilla = SEMILLA_FIJA) {
  const azar = crearAleatorio(semilla);
  const catMap = new Map(CATEGORIAS.map((c) => [c.id, c]));
  const prioMap = new Map(PRIORIDADES.map((p) => [p.id, { id: p.id, nombre: p.nombre }]));
  const estMap = new Map(ESTADOS.map((e) => [e.id, e]));
  const usrMap = new Map(USUARIOS.map((u) => [u.id, { id: u.id, nombre: u.nombre }]));

  const articulos = ARTICULOS_BASE.map((a, idx) => {
    const iso = new Date(Date.UTC(2026, 5, 1) + idx * MS_DIA).toISOString();
    return {
      id: idx + 1,
      titulo: a.titulo,
      problema: a.problema,
      sintomas: a.sintomas,
      causa: a.causa,
      solucion: a.solucion,
      categoria: { ...catMap.get(a.categoria) },
      activo: a.activo ?? true,
      verificado: a.verificado ?? true,
      fechaCreacion: iso,
      fechaActualizacion: iso,
    };
  });

  const borrador = [];
  POR_SEMANA.forEach((cantidad, semana) => {
    for (let k = 0; k < cantidad; k += 1) {
      const dia = azar.entero(0, 4);
      const minutos = azar.entero(7 * 60, 19 * 60 + 59);
      borrador.push(INICIO_UTC + semana * 7 * MS_DIA + dia * MS_DIA + minutos * 60_000);
    }
  });
  borrador.sort((x, y) => x - y);

  const responsables = USUARIOS.filter((u) => u.rol !== 'jefe_soporte');
  const rawIncidentes = borrador.map((creado, idx) => {
    const categoriaId = azar.ponderado([1, 2, 3, 4, 5], [28, 17, 18, 22, 15]);
    const [titulo, base] = azar.elegir(PLANTILLAS[categoriaId]);
    const area = azar.elegir(AREAS);
    const pesos = categoriaId === 3 ? [20, 38, 30, 12] : categoriaId === 5 ? [30, 38, 24, 8] : [34, 42, 18, 6];
    const prioridadId = azar.ponderado([1, 2, 3, 4], pesos);
    const usuario = azar.elegir(responsables);
    return {
      id: idx + 1,
      titulo,
      descripcion: `${base} Reportado por el área de ${area}.`,
      categoriaId,
      prioridadId,
      estadoId: 3,
      usuarioId: usuario.id,
      creado,
      resuelto: null,
    };
  });

  const pendientes = new Set();
  while (pendientes.size < TOTAL_ABIERTOS) {
    const candidatos = rawIncidentes.filter((x) => !pendientes.has(x.id));
    const pesos = candidatos.map((x) => {
      const edad = x.id / rawIncidentes.length;
      return (0.15 + edad * edad * 4) * (x.prioridadId === 4 ? 0.3 : 1);
    });
    pendientes.add(azar.ponderado(candidatos, pesos).id);
  }

  for (const inc of rawIncidentes) {
    if (pendientes.has(inc.id)) {
      inc.estadoId = azar.siguiente() < 0.55 ? 2 : 1;
      continue;
    }
    const [min, max] = HORAS_RESOLUCION[inc.prioridadId];
    const minutos = azar.entero(min * 60, max * 60);
    inc.resuelto = Math.min(inc.creado + minutos * 60_000, FIN_UTC - 60_000);
    inc.estadoId = inc.creado < FIN_UTC - 21 * MS_DIA && azar.siguiente() < 0.35 ? 4 : 3;
  }

  const incidentes = rawIncidentes
    .map((r) => ({
      id: r.id,
      titulo: r.titulo,
      descripcion: r.descripcion,
      categoria: { ...catMap.get(r.categoriaId) },
      prioridad: { ...prioMap.get(r.prioridadId) },
      estado: { ...estMap.get(r.estadoId) },
      responsable: { ...usrMap.get(r.usuarioId) },
      fechaCreacion: new Date(r.creado).toISOString(),
      fechaResolucion: r.resuelto === null ? null : new Date(r.resuelto).toISOString(),
    }))
    .sort((a, b) => b.fechaCreacion.localeCompare(a.fechaCreacion) || b.id - a.id);

  const authUsers = [
    ...USUARIOS.map((u) => ({
      id: u.id,
      nombre: u.nombre,
      correo: `${u.nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '.')}@iris.local`,
      rol: u.rol,
      contrasena: u.rol === 'experto' || u.rol === 'tecnico' ? 'Tecnico1234!' : 'Admin1234!',
      activo: true,
    })),
    {
      id: 11,
      nombre: 'Laura Méndez',
      correo: 'usuario@iris.local',
      rol: 'usuario',
      contrasena: 'Usuario1234!',
      activo: true,
    },
    {
      id: 12,
      nombre: 'Lucas Pajarito (Admin)',
      correo: 'admin@iris.local',
      rol: 'admin',
      contrasena: 'Admin1234!',
      activo: true,
    },
  ];

  // Agregar algunos incidentes propios de demostración para la cuenta de usuario final (id 11)
  // sin alterar los 150 incidentes base de la semilla determinista (usamos authUsers aparte).
  return {
    catalogos: {
      categorias: CATEGORIAS.map((c) => ({ ...c })),
      estados: ESTADOS.map((e) => ({ ...e })),
      prioridades: PRIORIDADES.map((p) => ({ ...p })),
      usuarios: USUARIOS.map((u) => ({ ...u })),
    },
    authUsers,
    incidentes,
    articulos,
    consultasPorIncidente: new Map(),
    nextConsultaId: 1,
    nextRespuestaId: 1,
  };
}

let activeDemoStore = null;

export function getDemoStore() {
  if (!activeDemoStore) {
    activeDemoStore = buildSeedStore(SEMILLA_FIJA);
  }
  return activeDemoStore;
}

export function resetDemoStore() {
  activeDemoStore = buildSeedStore(SEMILLA_FIJA);
  return activeDemoStore;
}
