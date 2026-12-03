# UniVersus: auditoría UX/UI y accesibilidad

Cambios integrados desde la versión mejorada del proyecto:

- Contraste reforzado en colores de marca, estados, placeholders y mensajes.
- Enlace para saltar al contenido, foco de teclado visible y áreas táctiles de al menos 44 px.
- Texto más legible, campos obligatorios identificados y estados que combinan texto, color e icono.
- Opción para mostrar contraseñas en login, registro y perfil.
- Validación con errores junto a cada campo, atributos ARIA y foco en el primer error.
- Mensajes de error más claros para participantes; detalles técnicos se registran en la consola.
- Diálogos de inscripción y publicación ya no se cierran al hacer clic accidentalmente en el fondo.
- Se respeta `prefers-reduced-motion` y se agregan bordes para el modo `forced-colors`.
- Administradores y organizadores pueden ver la sección del sorteo de demostración.
- El logo de navegación apunta al PNG transparente `Imagen/Logo.png`.

Pendiente:

1. `Claves-Usuarios.txt` y `pages/seed.html` quedan excluidos de los próximos commits. Las credenciales de prueba pueden seguir presentes en el historial de Git; cámbialas si aún están activas y considera limpiar el historial antes de publicar.
2. El flujo de recuperación de contraseña ya está conectado a Supabase. La URL de redirección debe estar permitida en la configuración de autenticación del proyecto y actualizarse para producción.
3. Conviene probar con lector de pantalla y con usuarios reales; estos cambios se revisaron sobre el código.
