# Verificación de la empresa en Meta

Revisado el 2026-11-27. La verificación va a nombre de Brunen SpA y es el primer paso para ser Tech Provider: sin ella Meta no deja pedir la revisión de la aplicación (App Review).

## Antes de empezar

1. **Control total del portafolio de negocio** donde está la aplicación de WhatsApp del bot. Verificar otro portafolio no sirve: quedaría sin conexión con la aplicación.
2. **Datos exactos de la empresa**, tal como salen en los documentos: razón social, dirección, teléfono y sitio web.
3. **Documentos vigentes**, emitidos por quien corresponde, en español. Meta no publica una lista por país; la columna de la derecha es nuestra lectura de sus categorías.

| Categoría que acepta Meta | Qué probablemente sirve en Chile |
|---|---|
| Escritura o certificado de constitución | Certificado de estatutos o de vigencia (Registro de Empresas y Sociedades, o Registro de Comercio) |
| Registro o licencia comercial | Patente municipal |
| Documento tributario emitido por el Estado (no vale uno hecho por uno mismo) | e-RUT o certificado de inicio de actividades del SII |
| Estado de cuenta bancario de la empresa | Cartola a nombre de Brunen SpA |
| Cuenta de servicios (solo prueba dirección y teléfono) | Cuenta de luz, agua o teléfono a nombre de Brunen SpA |

Tapar los datos personales que no hagan falta (por ejemplo, el RUT de una persona).

## Pasos

1. En el computador: [Centro de seguridad](https://business.facebook.com/latest/settings/security_center) → **Iniciar verificación**.
2. Si dice **No apta para verificación**, entrar por la aplicación: [developers.facebook.com/apps](https://developers.facebook.com/apps) → la aplicación → **Use cases → Customize** (WhatsApp) → **Tech Provider onboarding** → **Start verification**.
3. Escribir razón social, dirección, teléfono, correo y sitio web, iguales a los documentos.
4. Si la empresa no aparece en la lista, elegir que no está y subir los documentos.
5. Elegir cómo confirmar el vínculo: correo, llamada, SMS, WhatsApp o verificación del dominio. Si se elige correo, Meta puede pedir además probar que el dominio es de la empresa.
6. Enviar. La respuesta puede tardar hasta 14 días hábiles. Si se rechaza, se puede apelar en el mismo lugar.

Cambiar después los datos de la empresa obliga a verificar de nuevo.

## Lo que puede trabar la verificación

- El sitio carga por HTTPS (comprobado), pero la portada y la página de contacto no muestran la razón social ni la dirección. Conviene agregarlas al pie del sitio.
- Un enlace del sitio que lleve a un error también es motivo de rechazo.
- Dar datos falsos o verificar una empresa sin autorización puede dejar la cuenta bloqueada.

## Para el paso siguiente (App Review)

Meta pide ícono, categoría y **política de privacidad** publicada (en la portada y en la página de contacto no vimos enlace a una; el borrador está en [AVISO_PRIVACIDAD.md](AVISO_PRIVACIDAD.md)), más dos videos: un mensaje enviado desde la aplicación y recibido en WhatsApp, y la creación de una plantilla.

## Fuentes

- [Cómo verificar la empresa](https://www.facebook.com/business/help/2058515294227817)
- [Documentos aceptados](https://www.facebook.com/business/help/159334372093366)
- [Sobre la verificación](https://www.facebook.com/business/help/1095661473946872)
- [Motivos de rechazo](https://www.facebook.com/business/help/2342133782492969)
- [Ser Tech Provider](https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/get-started-for-tech-providers)
- [e-RUT del SII](https://www.sii.cl/destacados/erut/)
