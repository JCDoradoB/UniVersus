UniVersus

Plataforma web de torneos deportivos y de eSports universitarios. Permite publicar torneos, inscribirse, hacer el sorteo, programar partidos y consultar las llaves y la clasificación desde cualquier navegador, sin instalar nada.

Proyecto del curso Diseño de Contenido para Interfaces de Usuario (DCIU), Tecnología en Desarrollo de Software, Universidad del Valle, Sede Norte del Cauca. Desarrollado por Nexus Code Studio S.A.S. para el Área de Bienestar Universitario y Recreación.


El problema que resuelve:

Hoy las convocatorias y el seguimiento de los torneos (fútbol, baloncesto, ping pong, Valorant, FIFA, entre otros) se manejan con chats masivos de WhatsApp, afiches físicos y hojas de cálculo. Eso genera:

Llaves de eliminación desordenadas.
Pérdida de evidencias de marcadores.
Retrasos en los horarios de juego.
Poca visibilidad del rendimiento de los participantes.

UniVersus centraliza todo en un solo lugar.

Funcionalidades:

- Para todas las personas

Ver los torneos publicados, buscarlos por nombre y filtrarlos por deporte.
Consultar el estado de las inscripciones (abiertas, próximamente, cerradas, canceladas).
Ver el detalle de cada torneo con pestañas de información, grupos y posiciones, y llaves de eliminación.

- Para participantes

Crear una cuenta, iniciar sesión y recuperar la contraseña.
Inscribirse a un torneo, de forma individual o por equipos.
Recibir notificaciones, por ejemplo cuando se cancela un evento.
Administrar el perfil, cambiar la contraseña y ajustar la accesibilidad.

- Para organización y administración

Crear, editar, aplazar y cancelar eventos.
Ver las personas inscritas de cada evento.
Realizar el sorteo de participantes.
Gestionar los partidos y registrar marcadores, incluso por sets.
Elegir el formato: Llaves (Eliminación Directa) o Fase de Grupos + Eliminación.
Consultar el total de usuarios registrados (administración).


Tecnologías:  

Capa	Herramienta
Interfaz	HTML5, CSS3 y JavaScript con módulos ES (sin framework)
Backend y datos	Supabase (Auth, PostgreSQL y políticas RLS)
Cliente	@supabase/supabase-js v2, cargado desde CDN
Edición local	Visual Studio Code con Live Server
Diseño y gestión	Figma, GitHub y Trello
Estructura del proyecto
text
UniVersus/
├── index.html                 # Inicio con la lista pública de torneos
├── css/
│   └── styles.css             # Estilos, paleta y modos de accesibilidad
├── js/
│   ├── supabase.js            # Cliente de Supabase
│   ├── app.js                 # Lista pública y inscripción
│   ├── auth.js                # Inicio de sesión y registro
│   ├── recuperar.js           # Recuperación de contraseña
│   ├── perfil.js              # Perfil y cambio de contraseña
│   ├── a11y.js                # Preferencias de accesibilidad
│   ├── eventos.js             # Gestión de eventos (organización y administración)
│   ├── sorteo-pagina.js       # Sorteo de participantes
│   ├── detalle-torneo.js      # Detalle, clasificación y llaves
│   ├── notificaciones.js      # Panel de notificaciones
│   ├── roles.js               # Roles y permisos en el cliente
│   ├── torneos-utils.js       # Estados y fechas de torneos
│   ├── password-meter.js      # Medidor de seguridad de contraseña
│   └── demo.js                # Datos de demostración (modo file://)
├── pages/                     # Resto de las páginas HTML
├── Imagen/
│   └── Logo.png
├── supabase/
│   ├── schema/                # Tablas, políticas y funciones (01 a 04)
│   └── migrations/            # Historial de cambios de la base de datos
└── AUDITORIA-UX-A11Y.md 


Cómo ejecutarlo:


No hay paso de compilación: es un sitio estático.

Opción 1: Live Server (recomendada)
Instala Visual Studio Code y la extensión Live Server.
Clona el repositorio:
bash
git clone https://github.com/<tu-usuario>/UniVersus.git
cd UniVersus
Abre la carpeta en VS Code, haz clic derecho en index.html y elige Open with Live Server. El proyecto está configurado para el puerto 5502.
Opción 2: cualquier servidor estático
bash
# Con Python
python3 -m http.server 8080

# Con Node.js
npx serve .

Luego abre http://localhost:8080.


Configuración de Supabase
Crea un proyecto en Supabase.
En el editor SQL, ejecuta en orden los scripts de supabase/schema/:
01_tablas.sql
02_politicas_seguridad.sql
03_funciones_y_consultas.sql
04_politicas_partidos.sql
Revisa supabase/migrations/, que guarda el historial de cambios con su fecha. Si partes de una base nueva, comprueba qué migraciones ya están incluidas en el esquema antes de aplicarlas.
Abre js/supabase.js y reemplaza la URL del proyecto y la clave pública (publishable / anon key) por las tuyas.

Tablas principales: perfiles, torneos, partidos, inscripciones y notificaciones.

Roles
Rol	Qué puede hacer
participante: Ver torneos, inscribirse, recibir notificaciones y administrar su perfil.
organizador:	Todo lo anterior, más gestionar los eventos que crea.
administrador:	Todo lo anterior, más la administración general de la plataforma.

El rol se guarda en la tabla perfiles. Quien no tenga un rol válido se trata como participante.


AUDITORIA-UX-A11Y.md: mejoras de accesibilidad y pendientes.
Los documentos de diseño del curso (planificación, requisitos, casos de uso, historias de usuario y diseño de contenido) se entregan aparte, en formato Word.
Equipo

Nexus Code Studio S.A.S.

Integrante	Rol
Luis Mosquera	Director de proyecto / UX Lead y diseñador de contenido
Stiven Medina	Líder de diseño UI / Arquitectura frontend
Juan Dorado	Líder de QA / Analista de requisitos
