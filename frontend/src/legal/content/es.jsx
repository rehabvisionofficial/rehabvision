// =============================================================================
// Texto en español de las políticas. Debe decir exactamente lo mismo que en.jsx.
// Traducción para revisar por un hablante nativo o un abogado.
// =============================================================================

import { Link } from 'react-router'
import { BUSINESS as B, PLANS, POLICY as P, mailto } from '../business'

const planLabel = (plan, i) =>
  plan.maxPatients ? `Hasta ${plan.maxPatients} pacientes` : `Más de ${PLANS[i - 1].maxPatients} pacientes`

export default {
  privacy: {
    title: 'Política de privacidad',
    Body: () => (
      <>
        <p>
          Esta política explica qué datos personales recoge {B.name} («nosotros»), con sede en el Líbano,
          por qué, quién puede verlos y qué opciones tienes. Para cualquier pregunta o solicitud sobre privacidad,
          escribe a {mailto(B.privacyEmail)}.
        </p>

        <h2>Qué recogemos</h2>
        <ul>
          <li><b>Tu cuenta:</b> nombre, dirección de correo, si eres paciente o fisioterapeuta, y tu contraseña. Guardamos la contraseña solo como un hash irreversible, nunca la contraseña en sí.</li>
          <li><b>Restablecimiento de contraseña:</b> si usas «Contraseña olvidada», te enviamos por correo un enlace de un solo uso. Solo guardamos una versión cifrada (hash) de su código, y el enlace caduca a los 30 minutos.</li>
          <li><b>Fisioterapeutas:</b> un ID público (como PT-ABC234) que creamos para identificarte; también lo escribes en la nota de tus pagos por Whish. Los pacientes se unen a ti con una invitación, no con este ID.</li>
          <li><b>Pacientes:</b> a qué fisioterapeuta te has vinculado y los ejercicios que te asigna: ejercicio, lado, ángulos, rango seguro, número de repeticiones, cuándo parar y su confirmación de que tienes autorización para el ejercicio.</li>
          <li><b>Resultados de los ejercicios:</b> en cada sesión, el ejercicio y el lado, el plan en ese momento, el ángulo máximo alcanzado en cada repetición y si llegó al objetivo, el número de repeticiones, una puntuación de dolor opcional, y la fecha y la hora.</li>
          <li><b>Datos técnicos:</b> tu dirección IP se guarda brevemente en la memoria del servidor para limitar cuántas solicitudes puede hacer una conexión. No se guarda en nuestra base de datos. Nuestros proveedores de alojamiento pueden conservar sus propios registros.</li>
          <li><b>Facturación (solo fisioterapeutas e instituciones):</b> los datos necesarios para facturarte y registrar tus pagos. Los pagos se nos hacen directamente, fuera de la aplicación; nunca vemos ni guardamos números de tarjeta en la aplicación.</li>
          <li><b>Verificación de fisioterapeutas:</b> las fotos o escaneos que subes de tu documento de identidad o pasaporte (anverso y reverso), un selfi en directo con tu documento, tu carné de la OPTL (anverso y reverso) y el recibo de la cuota del año, tu título o convalidación, y la prueba de tu lugar de trabajo; opcionalmente, el seguro y los certificados de formación. También guardamos tu número de teléfono, tu región de ejercicio (que también se usa para las solicitudes de ayuda económica), el nombre de tu consulta, los idiomas en los que atiendes y la decisión de la revisión.</li>
          <li><b>Ayuda económica (fisioterapeutas que la solicitan):</b> las vías de ayuda que eliges y sus documentos: declaración y justificantes de ingresos, carta del municipio o del mokhtar, fechas de graduación, pruebas de desplazamiento, daños o lesiones, cartas de compromiso o de patrocinio, y la decisión.</li>
          <li><b>Pagos:</b> el plan que eliges, la referencia de transferencia de Whish Money que introduces, el importe y hasta cuándo has pagado.</li>
          <li><b>Dolor e incidentes:</b> después de una sesión, los pacientes pueden valorar su dolor de 0 a 10 y describir un problema. Tu fisioterapeuta lo ve junto con la sesión.</li>
          <li><b>Tu región (pacientes, opcional):</b> al registrarse, un paciente puede elegir su región. La usamos para mostrar primero esa región en la página de Fisioterapeutas; los fisioterapeutas no la ven. Para cambiarla o borrarla, escribe a {mailto(B.privacyEmail)}.</li>
          <li><b>Lista de espera (pacientes, opcional):</b> si te unes a la lista de espera, guardamos la fecha en que te uniste y la de nuestro último correo, y usamos tu región y tu correo para avisarte cuando un fisioterapeuta de allí acepte nuevos pacientes. Podemos decir a los fisioterapeutas cuántas personas esperan en cada región, nunca quiénes son. Sales de la lista al conectarte con un fisioterapeuta, o en cualquier momento desde la aplicación o con el enlace de nuestro correo.</li>
        </ul>
        <p>Los planes y resultados de ejercicio son <b>datos de salud</b>. Solo los usamos para prestarte el servicio a ti y a tu fisioterapeuta.</p>

        <h2>Programas, mensajes y recordatorios</h2>
        <ul>
          <li><b>Programas.</b> Cada versión de tu programa que publica tu fisioterapeuta: ejercicios, series, descanso, indicaciones, días previstos, fechas y pausas, y si la has abierto. Guardamos las versiones antiguas para que los resultados pasados sigan unidos al programa con el que se hicieron.</li>
          <li><b>Después de un ejercicio.</b> Cómo terminó, cuántas veces y cuánto tiempo la cámara te perdió de vista, si lo midió la cámara o se anotó a mano y, solo si respondes, lo difícil que fue y qué te lo impidió. Si te saltas un día, guardamos la fecha y el motivo que elijas.</li>
          <li><b>Mensajes.</b> Lo que tú y tu fisioterapeuta os escribís, y cuándo se envió y se vio. Si te desvinculas, conservas tus mensajes y ya no podrá abrirlos.</li>
          <li><b>Revisión.</b> Cuándo tu fisioterapeuta marcó uno de tus avisos como visto o resuelto.</li>
          <li><b>Notas privadas y plantillas de los fisioterapeutas.</b> En la aplicación, solo el fisioterapeuta que escribió una nota sobre un paciente puede leerla. Los pacientes pueden preguntarnos por ellas en la dirección de arriba. Las plantillas de programa no contienen datos de pacientes.</li>
          <li><b>Tu objetivo personal y tus opciones de visualización.</b> Solo los ves tú.</li>
          <li><b>Recordatorios.</b> Las notificaciones están desactivadas hasta que las actives. Entonces guardamos las horas y la zona horaria que elijas, una dirección que crea tu navegador para cada dispositivo y qué recordatorios se enviaron, para no enviar ninguno dos veces. Las notificaciones pasan por el servicio del fabricante de tu navegador (como Google, Apple, Mozilla o Microsoft). Solo dicen que hay algo nuevo: ningún nombre, ejercicio ni dato de salud. Desactivarlas o cerrar sesión elimina ese dispositivo.</li>
        </ul>

        <h2>Qué no recogemos</h2>
        <ul>
          <li><b>Ningún vídeo ni foto de tus ejercicios.</b> La imagen de la cámara se analiza en tu propio dispositivo para medir el ángulo de tu articulación. Nunca se sube ni se guarda. Solo se envían los resultados y avisos indicados arriba.</li>
          <li><b>Ningún rastreo.</b> {B.name} no tiene herramientas de analítica, publicidad ni redes sociales, y no instala cookies. Consulta <Link to="/cookies">Cookies y almacenamiento</Link>.</li>
          <li>No vendemos tus datos ni los usamos para publicidad.</li>
        </ul>

        <h2>Quién puede ver tus datos</h2>
        <ul>
          <li><b>Tu fisioterapeuta</b>, cuando te vinculas a él: tu nombre, tu correo, los ejercicios asignados, tus resultados, los mensajes entre vosotros, los problemas, el dolor, las preguntas y los días saltados que comuniques, y una lista de lo que tiene que revisar. Ve todos los resultados del tiempo en que estáis vinculados; de los anteriores, solo los que estén entre tus 50 más recientes. Si quitas a tu fisioterapeuta, ya no podrá ver ninguno de tus datos en {B.name} y se borrarán los ejercicios que te asignó.</li>
          <li><b>Los pacientes</b> que abren la invitación de un fisioterapeuta ven su nombre y su ID.</li>
          <li><b>Los proveedores de servicios</b> que hacen funcionar el servicio para nosotros: Vercel (aloja el sitio web), Render (ejecuta nuestro servidor), nuestra base de datos privada MongoDB, OpenRouter (hace funcionar el asistente de IA, ver más abajo), Cloudflare R2 (almacenamiento privado de los documentos, fotos y vídeos subidos) y nuestro proveedor de correo (envía los correos de la aplicación, como el restablecimiento de contraseña, y reenvía los mensajes de comentarios a nuestro equipo). Solo pueden usar los datos para prestarnos su servicio.</li>
          <li>Las autoridades, solo cuando la ley nos obligue a compartirlos.</li>
          <li><b>Nuestro equipo de revisión</b> ve los documentos de verificación y de ayuda de los fisioterapeutas, solo para decidir sobre ellos. Con tu consentimiento podemos comprobarlos con el Colegio de Fisioterapeutas (OPTL) o con quien los emitió, y auditar cada trimestre alrededor del 10 % de los expedientes de ayuda aprobados.</li>
          <li><b>Los pacientes con sesión iniciada</b> ven el nombre, la región, la consulta, los idiomas y la insignia de verificado de los fisioterapeutas que eligen aparecer en el directorio.</li>
        </ul>

        <h2>Página de Fisioterapeutas, valoraciones y destacados</h2>
        <ul>
          <li><b>Perfiles públicos.</b> Un fisioterapeuta verificado que acepta aparecer muestra a los pacientes con sesión iniciada su nombre, foto, título, región y zona (nunca una dirección exacta), su clínica y, si quiere, la dirección de la clínica y un enlace al mapa, sus años de experiencia, especialidades, idiomas, una breve presentación, las visitas a domicilio y el seguimiento en línea, su valoración media y los comentarios de pacientes que decide destacar. Su teléfono solo aparece como botón de WhatsApp, y solo si lo activa. Puede cambiar u ocultar todo esto en cualquier momento.</li>
          <li><b>Las fotos de perfil</b> se recortan y reducen en el dispositivo del fisioterapeuta y se guardan en nuestro almacenamiento privado. Se muestran mediante un enlace que cambia con cada foto nueva y se eliminan al sustituirlas o quitarlas. Nuestro equipo de revisión puede quitar una foto que incumpla nuestras normas.</li>
          <li><b>Valoraciones y comentarios.</b> Un paciente puede valorar a un fisioterapeuta tras una sesión completada con él. Las estrellas cuentan en la valoración media pública de ese fisioterapeuta (visible a partir de {P.minRatings} valoraciones). Un comentario se muestra a los pacientes con sesión iniciada con el nombre y la inicial del apellido del paciente, o como «Anónimo», según elija, y solo se destaca en el perfil si el paciente lo aceptó. Nunca mostramos ni enviamos la dirección de correo de un paciente. La valoración se mantiene si el paciente quita después a ese fisioterapeuta; el paciente puede editarla o eliminarla cuando quiera.</li>
          <li><b>Correos de valoraciones.</b> El fisioterapeuta recibe un correo por cada valoración nueva o modificada con las estrellas, el comentario y la opción de visualización del paciente, en el idioma de la aplicación que usa. Guardamos ese idioma con cada cuenta para escribir a cada persona en su idioma.</li>
          <li><b>Denuncias.</b> Cuando alguien denuncia un comentario, nuestro equipo de revisión ve el comentario, el motivo y quién lo denunció, solo para decidir si mantenerlo, ocultarlo o eliminar la valoración.</li>
          <li><b>Pagos de destacado.</b> Para un destacado guardamos la región, el número de días, el importe, la referencia de la transferencia de Whish y las fechas, como en los pagos de los planes.</li>
        </ul>

        <h2>Comentarios, vídeos de ejercicios y nuestro equipo de revisión</h2>
        <ul>
          <li><b>Comentarios.</b> Cuando nos envías un comentario (un problema, una idea, una opinión o una petición de ayuda), guardamos tu mensaje, su tipo, si eres paciente o fisioterapeuta, la fecha, la respuesta de nuestro equipo y si está resuelto. Nuestro equipo de revisión lo lee para responderte y mejorar {B.name}. Lo conservamos mientras tu cuenta esté abierta. También enviamos tu mensaje, con tu nombre, tu correo electrónico y tu tipo de cuenta, al buzón de nuestro equipo para que pueda responderte.</li>
          <li><b>Asistente de IA.</b> El asistente del área de Ayuda es opcional. Cuando lo usas, tus mensajes, tu nombre de pila, si eres paciente o fisioterapeuta y el idioma de la aplicación se envían a través de OpenRouter a un proveedor de modelos de IA (el modelo puede cambiar), que puede estar fuera de tu país. Los modelos gratuitos pueden guardar lo que escribes o usarlo para mejorar sus modelos, así que no escribas datos de salud, contraseñas ni otra información personal. No guardamos la conversación en nuestro servidor; tu navegador solo la conserva hasta que cierras la pestaña. Las respuestas las escribe una IA y pueden ser erróneas. Si pasas una pregunta a nuestro equipo, se trata como un comentario.</li>
          <li><b>Creador de ejercicios con IA (fisioterapeutas).</b> Si un fisioterapeuta pide a la IA que prepare un ejercicio, la descripción que escribe y el idioma de la app se envían a través de OpenRouter a un proveedor de modelos de IA, de la misma forma y con los mismos límites que el asistente anterior. Pedimos a los fisioterapeutas que no escriban nombres de pacientes ni datos de salud. Solo guardamos el ejercicio que el fisioterapeuta revisa y guarda, no la descripción.</li>
          <li><b>Vídeos, fotos y enlaces de ejercicios.</b> Un fisioterapeuta puede añadir a un ejercicio vídeos (grabados en la app o subidos, hasta 50 MB), fotos, PDF y enlaces. Solo los pacientes de ese fisioterapeuta los ven. Los archivos se guardan en nuestro almacenamiento privado y se eliminan cuando el fisioterapeuta los quita. Los fisioterapeutas solo pueden grabar a pacientes con su consentimiento.</li>
          <li><b>YouTube.</b> Cuando una página muestra un vídeo de YouTube, tu navegador lo carga desde el servicio de privacidad mejorada de YouTube (youtube-nocookie.com), así que Google recibe tu dirección IP y los datos de tu navegador. Cuando lo reproduces, YouTube puede guardar elementos en tu navegador según la política de privacidad de Google. Los clips subidos no usan YouTube.</li>
          <li><b>Vimeo.</b> Cuando una página muestra un vídeo de Vimeo, tu navegador lo carga desde el reproductor de Vimeo con el seguimiento desactivado (dnt=1), así que Vimeo recibe tu dirección IP y datos del navegador según su propia política de privacidad. Los demás enlaces abren el otro sitio en una pestaña nueva, con sus propias reglas.</li>
          <li><b>Ejercicios creados por fisioterapeutas.</b> Un fisioterapeuta puede crear sus propios ejercicios (nombre, instrucciones, ángulos y posiciones del modelo corporal). Solo él puede verlos y asignarlos, salvo que proponga uno para la lista común; entonces nuestro equipo de revisión lo ve para decidir.</li>
          <li><b>La vista de fisioterapeutas de nuestro equipo de revisión.</b> Para gestionar la verificación, las suscripciones, las ayudas y el soporte, nuestro equipo de revisión ve la cuenta de cada fisioterapeuta en un solo lugar: perfil, verificación, plan y pagos, ayuda, documentos y cuántos pacientes y ejercicios propios tiene. Solo muestra cifras, nunca nombres ni resultados de pacientes.</li>
          <li><b>Decisiones sobre cuentas.</b> Si nuestro equipo bloquea una cuenta o cambia una suscripción a mano, guardamos la fecha, el motivo y quién lo decidió. Un fisioterapeuta bloqueado no puede iniciar sesión y queda oculto para los pacientes.</li>
        </ul>

        <h2>Por qué los usamos (base jurídica)</h2>
        <ul>
          <li>Datos de cuenta y facturación: para prestar el servicio que contrataste.</li>
          <li>Datos de salud (planes y resultados de ejercicio): con tu consentimiento explícito, dado al crear una cuenta de paciente. Puedes retirarlo en cualquier momento quitando a tu fisioterapeuta o pidiéndonos que borremos tu cuenta. La retirada no afecta al uso anterior.</li>
          <li>Dirección IP para limitar solicitudes: para mantener el servicio seguro y disponible.</li>
          <li>Comentarios, decisiones sobre cuentas y registros de revisión: para responderte, mantener el servicio seguro y aplicar nuestras condiciones.</li>
          <li>Asistente de IA: para responder a las preguntas que decides hacerle (opcional; siempre puedes escribir a nuestro equipo).</li>
        </ul>
        <p>Cumplimos la Ley libanesa n.º 81 de 2018 sobre transacciones electrónicas y datos personales y, para los usuarios de la Unión Europea, el Reglamento General de Protección de Datos (RGPD).</p>

        <h2>Dónde se guardan tus datos</h2>
        <p>Nuestros servidores y nuestra base de datos pueden estar fuera de tu país. Cuando la ley lo exige, aplicamos las garantías adecuadas a estas transferencias.</p>

        <h2>Mensajes hablados</h2>
        <p>El entrenador de ejercicios dice frases cortas (como «Muy bien»). En español, inglés, francés e italiano son grabaciones generadas por ordenador y alojadas en nuestro sitio web. En los demás idiomas, o si una grabación no se puede reproducir, el entrenador usa la síntesis de voz integrada de tu navegador. Algunos navegadores usan para ello un servicio de voz en línea de su fabricante. Las frases son las mismas para todos y no contienen datos personales.</p>

        <h2>Cuánto tiempo los conservamos</h2>
        <p>Conservamos tu cuenta y tus resultados mientras tu cuenta esté abierta. Cuando nos pidas borrar tu cuenta, la borraremos junto con sus resultados en un plazo de {P.deletionDays} días, salvo los registros que la ley nos obligue a conservar (como las facturas).</p>
        <p>Los documentos de verificación y de ayuda se conservan mientras tu cuenta esté abierta, para poder revisarlos cada año y auditar las ayudas. Cuando termina un periodo de ayuda, borramos sus documentos en un plazo de 12 meses, salvo que una auditoría o una disputa los necesite.</p>

        <h2>Tus derechos</h2>
        <p>Puedes pedir ver los datos que tenemos sobre ti, corregirlos, borrarlos, recibir una copia u oponerte a su uso o limitarlo. Para hacer una solicitud, incluido cerrar tu cuenta, escribe a {mailto(B.privacyEmail)}. Respondemos en un plazo de {P.deletionDays} días. Si no quedas satisfecho, puedes reclamar ante la autoridad de protección de datos de tu país de residencia.</p>

        <h2>Seguridad</h2>
        <p>Las contraseñas se guardan solo como hash. En la aplicación hay que iniciar sesión para ver cualquier dato personal, y los datos de un paciente solo los pueden ver ese paciente y su fisioterapeuta vinculado. Nuestro equipo y nuestros proveedores solo acceden a los datos cuando es necesario para hacer funcionar o reparar el servicio. Ningún sistema es totalmente seguro; si una brecha te afecta, te lo comunicaremos como exige la ley.</p>

        <h2>Menores</h2>
        <p>Los pacientes menores de {P.adultAge} años solo pueden usar {B.name} bajo la supervisión de un progenitor o tutor, que crea y gestiona la cuenta y da los consentimientos en nombre del menor.</p>

        <h2>Cambios</h2>
        <p>Actualizaremos esta página cuando cambie lo que recogemos, y cambiaremos la fecha de arriba.</p>
      </>
    ),
  },

  terms: {
    title: 'Condiciones de uso',
    Body: () => (
      <>
        <p>
          Estas condiciones se aplican cuando usas {B.name}, con sede en el Líbano. Al crear una cuenta aceptas estas
          condiciones, la <Link to="/privacy">Política de privacidad</Link> y, en el caso de fisioterapeutas e instituciones,
          la <Link to="/pricing">Política de precios, cancelación y reembolsos</Link>.
        </p>

        <h2>Qué es {B.name}</h2>
        <p>Una herramienta que permite a un fisioterapeuta asignar ejercicios en casa y al paciente hacerlos delante de una cámara, con indicaciones en pantalla y habladas sobre el ángulo de la articulación y las repeticiones.</p>

        <h2>No es consejo médico ni sirve para emergencias</h2>
        <ul>
          <li>{B.name} no diagnostica ni trata ninguna enfermedad y no sustituye a tu fisioterapeuta ni a tu médico.</li>
          <li>Los ángulos que mide la cámara son estimaciones. Pueden ser erróneos por la iluminación, la posición de la cámara, la ropa o la parte del cuerpo que se ve.</li>
          <li>Sigue las instrucciones de tu fisioterapeuta. Detente y pide consejo si sientes dolor o síntomas nuevos, o si algo de tu plan indica que pares.</li>
          <li>En caso de emergencia, llama al número de emergencias local.</li>
        </ul>

        <h2>Tu cuenta</h2>
        <ul>
          <li>Da datos correctos y mantén tu contraseña en secreto. Una cuenta es para una sola persona.</li>
          <li>Los pacientes menores de {P.adultAge} años solo pueden usar {B.name} bajo la supervisión de un progenitor o tutor, que es responsable de la cuenta.</li>
        </ul>

        <h2>Fisioterapeutas e instituciones</h2>
        <ul>
          <li>Debes estar cualificado y autorizado para ejercer donde tratas a los pacientes.</li>
          <li>Eres responsable de los ejercicios, ángulos, rangos seguros y criterios para parar que asignas, y de confirmar que cada paciente tiene autorización clínica para ellos.</li>
          <li>Usa los datos de los pacientes solo para tratarlos y cumple las normas profesionales y de datos de salud que te correspondan.</li>
          <li>Las suscripciones, la cancelación y los reembolsos se rigen por la <Link to="/pricing">Política de precios, cancelación y reembolsos</Link>.</li>
          <li><b>Verificación:</b> los pacientes solo pueden encontrarte y añadirte cuando nuestro equipo ha verificado tus documentos. Los revisamos cada año, con un periodo de gracia de 30 días. Podemos suspender una cuenta cuyos documentos sean falsos o estén caducados.</li>
          <li><b>Atención a distancia:</b> {B.name} apoya los ejercicios en casa que tú prescribes. Asegúrate de que cualquier seguimiento a distancia esté permitido por las normas que te aplican; World Physiotherapy indica que la telesalud no está permitida en el Líbano, así que pide asesoramiento por escrito antes de ofrecer tratamiento a distancia.</li>
          <li><b>La ayuda económica</b> la decide nuestro equipo. Los documentos falsos suponen la retirada de la ayuda y la imposibilidad de volver a solicitarla durante 12 meses.</li>
        </ul>

        <h2>Valoraciones, comentarios y destacados</h2>
        <ul>
          <li>Las valoraciones deben ser sinceras y sobre tu propio tratamiento. No escribas insultos, amenazas ni discriminación, datos de salud de otras personas, datos de contacto personales ni publicidad.</li>
          <li>Los fisioterapeutas no deben ofrecer nada a los pacientes (descuentos, regalos, sesiones gratis) a cambio de una valoración, no deben valorarse a sí mismos y no deben presionar a un paciente para que cambie su valoración.</li>
          <li>Nuestro equipo de revisión puede ocultar un comentario, eliminar una valoración abusiva o falsa y quitar una foto de perfil que no sea una foto clara y profesional del fisioterapeuta.</li>
          <li>«Destacado» es una posición de pago, o concedida por nuestro equipo. Los fisioterapeutas destacados aparecen primero en su región, en orden aleatorio y siempre con la etiqueta «Destacado». No es una recomendación de {B.name} y no cambia las valoraciones ni la verificación.</li>
        </ul>

        <h2>Precio</h2>
        <p>{B.name} es gratis para los pacientes. Los fisioterapeutas pagan un plan mensual, por transferencia de Whish Money, que nosotros confirmamos. Los planes, descuentos, ayudas y reembolsos se explican en la <Link to="/pricing">Política de precios, cancelación y reembolsos</Link>.</p>

        <h2>Uso aceptable</h2>
        <p>No hagas un mal uso del servicio: no accedas a cuentas ni datos de otras personas, no intentes romperlo ni sobrecargarlo y no hagas nada ilegal.</p>

        <h2>Disponibilidad y cambios</h2>
        <p>Trabajamos para que {B.name} funcione, pero no podemos prometer que esté siempre disponible o libre de errores. Podemos cambiar o retirar funciones, y actualizaremos estas condiciones cuando lo hagamos.</p>

        <h2>Responsabilidad</h2>
        <p>No somos responsables de las pérdidas causadas por usar ejercicios o mediciones en contra del consejo de tu fisioterapeuta, ni por hechos fuera de nuestro control. Nada en estas condiciones limita la responsabilidad que la ley no permite limitar, ni tus derechos como consumidor.</p>

        <h2>Dejar de usar el servicio</h2>
        <p>Puedes dejar de usar {B.name} en cualquier momento y pedirnos que borremos tu cuenta ({mailto(B.privacyEmail)}). Podemos suspender una cuenta que incumpla estas condiciones.</p>

        <h2>Ley aplicable y contacto</h2>
        <p>Estas condiciones se rigen por las leyes del Líbano, y las disputas las resuelven los tribunales competentes del Líbano, sin perjuicio de los derechos que te concedan las leyes del país donde vives. Preguntas: {mailto(B.email)}.</p>
      </>
    ),
  },

  pricing: {
    title: 'Precios, cancelación y reembolsos',
    Body: () => (
      <>
        <p>{B.name} es <b>gratis para los pacientes</b>. Cada fisioterapeuta paga un plan mensual según cuántos pacientes activos tiene. Pagas por transferencia de Whish Money e introduces la referencia del recibo en la aplicación; la confirmamos en 1 día laborable.</p>

        <h2>Precios</h2>
        <table className="data-table">
          <thead><tr><th>Pacientes vinculados a la vez</th><th>Precio por fisioterapeuta</th></tr></thead>
          <tbody>
            {PLANS.map((plan, i) => (
              <tr key={plan.price}><td>{planLabel(plan, i)}</td><td>{plan.price} $ al mes</td></tr>
            ))}
          </tbody>
        </table>
        <p>Los precios están en dólares estadounidenses. Cada parte paga sus propias comisiones bancarias o de transferencia. Si se aplica algún impuesto, aparece en la factura. Una institución paga el mismo precio por cada uno de sus fisioterapeutas, salvo que acordemos otra cosa por escrito.</p>

        <h2>Ayuda económica</h2>
        <ul>
          <li>Cinco vías pueden reducir el precio: inicio de carrera (graduado en los últimos 24 meses, una sola vez), dificultades económicas (según tus ingresos netos por la actividad), guerra o desplazamiento (tu consulta, casa o actividad se vio afectada), compromiso de atención comunitaria (sesiones gratuitas o reducidas para pacientes derivados con pocos recursos) y plazas patrocinadas (pagadas por una ONG, el Ministerio de Salud Pública, la OPTL o una universidad).</li>
          <li>Al solicitarla, confirmas dónde está tu consulta. Los precios habituales y las necesidades de tu región cuentan en nuestra decisión, incluso sin otra vía, y tu prueba de lugar de trabajo confirma la región.</li>
          <li>Los descuentos tienen un límite y el precio nunca baja de 6 $ al mes, salvo que un patrocinador pague tu plaza.</li>
          <li>Decidimos en 5 días laborables según tus documentos. Los descuentos grandes los revisan dos revisores. La ayuda dura 6 meses y se renueva con justificantes nuevos.</li>
        </ul>

        <h2>Pago anual, piloto y recomendaciones</h2>
        <ul>
          <li>Paga 12 meses por adelantado al precio de 10.</li>
          <li>Los fisioterapeutas del piloto pagan además la mitad durante 12 meses después del primer mes gratis.</li>
          <li>Recomienda a otro fisioterapeuta con tu ID público: los dos recibís un mes gratis cuando esté verificado.</li>
        </ul>

        <h2>Destacado</h2>
        <ul>
          <li>Un fisioterapeuta verificado con el perfil público completo puede aparecer destacado al principio de la página de Fisioterapeutas, en su propia región de trabajo, durante {P.featureDays} días.</li>
          <li>El precio parte del precio de 1 día que se muestra en la app antes de pagar, y es más barato por día en periodos más largos (3, 7, 14 y 30 días). La ayuda económica no se aplica.</li>
          <li>Pagas por transferencia de Whish Money. El destacado empieza cuando confirmamos el pago, o en la primera fecha en que quede un hueco libre: solo unos pocos fisioterapeutas (ahora {P.featureSlots}) están destacados por región a la vez. La aplicación muestra esa fecha antes de pagar.</li>
          <li><b>Reembolsos:</b> un destacado no se reembolsa una vez que ha empezado. Antes de que empiece puedes pedir el reembolso completo. Si no encontramos tu pago, el destacado no empieza y te avisamos. Si cancelamos un destacado en curso sin que hayas incumplido las <Link to="/terms">Condiciones</Link>, te devolvemos los días no usados.</li>
        </ul>

        <h2>Facturación</h2>
        <ul>
          <li><b>Antes de pagar:</b> abrir una cuenta y usar la demo es gratis. Tus documentos deben aprobarse en los {P.verifyDays} días siguientes al registro; el tiempo que tardamos en revisarlos no cuenta. Después, la demo se cierra, tu cuenta se conserva y puedes seguir enviando tus documentos. Una vez aprobados, tienes {P.exploreDays} días para explorar la aplicación y crear ejercicios. Después pagas para continuar. Puedes invitar a pacientes cuando hayas pagado.</li>
          <li><b>Piloto:</b> solo los fisioterapeutas aceptados en el piloto reciben {P.trialDays} días gratis, contados desde el día en que se aprueban sus documentos.</li>
          <li>Se te factura cada mes, por adelantado, desde el día en que empieza tu suscripción.</li>
          <li>El cambio de plan se aplica al momento. Solo puedes pasar a un plan más pequeño si tus pacientes actuales caben en él. El nuevo precio se aplica desde tu próximo pago; el mes ya pagado no se vuelve a cobrar ni se reembolsa.</li>
          <li>No puedes vincular más pacientes de los que permite tu plan; primero elige un plan mayor en Plan y facturación.</li>
        </ul>

        <h2>Cancelación</h2>
        <ul>
          <li>Puedes cancelar en cualquier momento escribiendo a {mailto(B.email)}. No hay permanencia mínima ni penalización por cancelar.</li>
          <li>La cancelación tiene efecto al final del mes que ya has pagado. Mantienes el acceso completo hasta entonces y no se te vuelve a cobrar.</li>
          <li>Después podemos limitar tu cuenta para que no puedas vincular nuevos pacientes ni asignar ejercicios hasta que vuelvas a suscribirte. Tus pacientes conservan sus cuentas gratuitas y sus propios resultados.</li>
        </ul>

        <h2>Reembolsos</h2>
        <ul>
          <li><b>Garantía del primer pago:</b> si eres nuevo en {B.name}, puedes obtener el reembolso completo de tu primer pago pidiéndolo en un plazo de {P.moneyBackDays} días desde que lo hiciste.</li>
          <li><b>Siempre se reembolsan:</b> los pagos duplicados, los errores de facturación y cualquier cargo hecho después de que tu cancelación tuviera efecto.</li>
          <li><b>Interrupciones largas:</b> si {B.name} no está disponible durante más de {P.outageHours} horas seguidas por un problema nuestro, te reembolsamos o abonamos esos días, de forma proporcional, si lo pides.</li>
          <li><b>Si cerramos el servicio</b> o cerramos tu cuenta sin que hayas incumplido las <Link to="/terms">Condiciones</Link>, te reembolsamos la parte no usada del mes pagado.</li>
          <li>En los demás casos, los meses ya empezados no se reembolsan, tampoco si cancelas a mitad de mes.</li>
          <li>Las cuentas cerradas por incumplir las Condiciones no reciben reembolso del mes en curso.</li>
        </ul>

        <h2>Cómo pedir un reembolso</h2>
        <p>Escribe a {mailto(B.email)} en un plazo de {P.refundRequestDays} días desde el pago, con tu nombre y la fecha del pago. Respondemos en {P.refundReplyDays} días hábiles y pagamos los reembolsos aprobados en {P.refundPayDays} días, por el mismo medio con el que pagaste siempre que sea posible.</p>

        <h2>Retraso en el pago</h2>
        <p>Si tu periodo pagado, o tu primer mes gratis, termina y no pagas en {P.latePaymentDays} días, tu cuenta queda en pausa hasta que pagues: puedes seguir iniciando sesión, ver a tus pacientes y quitarlos, y tus pacientes siguen con sus ejercicios actuales, pero no puedes vincular pacientes nuevos ni cambiar los planes de ejercicios. Mientras está en pausa, ningún paciente nuevo puede vincularse contigo. Nunca borramos los datos de los pacientes por un retraso en el pago.</p>

        <h2>Cambios de precio</h2>
        <p>Te avisaremos por correo al menos {P.priceNoticeDays} días antes de un cambio de precio. El nuevo precio se aplica desde tu primer mes de facturación posterior al aviso, y puedes cancelar antes.</p>

        <h2>Tus derechos legales</h2>
        <p>Nada en esta política limita los derechos que te reconozcan las leyes de protección del consumidor que te sean aplicables.</p>
      </>
    ),
  },

  cookies: {
    title: 'Cookies y almacenamiento',
    Body: () => (
      <>
        <p>{B.name} <b>no instala cookies</b> ni usa analítica, publicidad o rastreadores de terceros. Guarda unos pocos elementos en el almacenamiento local de tu navegador, solo para que funcionen las funciones que usas:</p>
        <table className="data-table">
          <thead><tr><th>Elemento</th><th>Para qué sirve</th><th>Cuándo se borra</th></tr></thead>
          <tbody>
            <tr><td><code>authToken</code></td><td>Mantiene tu sesión iniciada</td><td>Cuando cierras sesión o cuando caduca el inicio de sesión</td></tr>
            <tr><td><code>pendingSessions</code></td><td>Resultados de ejercicios guardados sin conexión, para enviarlos más tarde</td><td>En cuanto se envían</td></tr>
            <tr><td><code>appLanguage</code></td><td>El idioma que elegiste para la aplicación</td><td>Cuando borras los datos del navegador</td></tr>
            <tr><td><code>routineDraft</code></td><td>Las repeticiones contadas hasta ahora, para no perderlas si se cierra la página</td><td>Cuando se guarda el ejercicio</td></tr>
            <tr><td><code>draft</code> <code>programDraft</code></td><td>Un mensaje o programa que aún no has enviado</td><td>Cuando lo envías, cierras sesión o cierras la pestaña</td></tr>
            <tr><td><code>supportChat</code> <code>welcomedBack</code> <code>pendingInvite</code></td><td>Tu conversación con el asistente, un saludo que cerraste y la invitación que abriste</td><td>Cuando cierras la pestaña</td></tr>
            <tr><td><code>demoState</code> <code>demoTipsSeen</code> <code>demoTipsOff</code></td><td>Los datos de ejemplo y los consejos de la demo para fisioterapeutas</td><td>Cuando borras los datos del navegador</td></tr>
            <tr><td><code>coachLanguage</code></td><td>El idioma del entrenador que elegiste</td><td>Cuando borras los datos del navegador</td></tr>
            <tr><td><code>storageNoticeSeen</code></td><td>Recuerda que cerraste el aviso de almacenamiento</td><td>Cuando borras los datos del navegador</td></tr>
            <tr><td><code>physiosRegion</code></td><td>La región que elegiste en la página de Fisioterapeutas</td><td>Cuando borras los datos del navegador</td></tr>
          </tbody>
        </table>
        <p>Si tu fisioterapeuta añade un vídeo de YouTube a un ejercicio, se carga desde youtube-nocookie.com. Cuando lo reproduces, YouTube puede guardar sus propios elementos en tu navegador según la política de privacidad de Google; {B.name} no puede leerlos ni controlarlos. Consulta la <Link to="/privacy">Política de privacidad</Link>.</p>
        <p>Los vídeos de Vimeo se cargan desde player.vimeo.com con el seguimiento desactivado. Al reproducir uno, Vimeo puede guardar elementos necesarios para reproducirlo según su propia política de privacidad; {B.name} no puede leerlos ni controlarlos.</p>
        <p>Estos elementos son estrictamente necesarios para el servicio que pediste, por eso no pedimos consentimiento para usarlos. Si alguna vez añadimos cookies o analítica opcionales, te pediremos antes tu consentimiento y podrás rechazarlo.</p>
        <p>Puedes borrar estos elementos en cualquier momento desde los ajustes del navegador (para este sitio: borrar datos del sitio). Se cerrará tu sesión y se perderán los resultados que aún no se hayan enviado.</p>
      </>
    ),
  },

  accessibility: {
    title: 'Accesibilidad',
    Body: () => (
      <>
        <p>Queremos que todas las personas, incluidas las que sienten dolor, las mayores y las que tienen alguna discapacidad, puedan usar {B.name}. Nuestro objetivo es cumplir las Pautas de Accesibilidad para el Contenido Web (WCAG) 2.2 en el nivel AA.</p>
        <h2>Lo que hemos hecho</h2>
        <ul>
          <li>Texto grande por defecto (18 px), colores de alto contraste y botones de al menos 44 píxeles de alto.</li>
          <li>Todo se puede usar con el teclado, con un contorno de foco bien visible.</li>
          <li>Los campos de los formularios tienen etiquetas visibles y los errores se explican con palabras, no solo con colores.</li>
          <li>El entrenador de ejercicios da sus indicaciones en voz alta, así que no hace falta mirar la pantalla.</li>
          <li>Las animaciones se reducen si tu dispositivo está configurado para reducir el movimiento.</li>
          <li>La aplicación, el entrenador de ejercicios y estas políticas están disponibles en ocho idiomas: árabe (de derecha a izquierda), armenio occidental, inglés, francés, español, alemán, italiano y turco.</li>
        </ul>
        <h2>Limitaciones conocidas</h2>
        <ul>
          <li>El entrenador de ejercicios necesita una cámara y que se vea suficiente parte de tu cuerpo para medir los ángulos.</li>
          <li>Algunos mensajes técnicos poco frecuentes del servidor, que solo aparecen si algo falla dentro de la aplicación, están solo en inglés.</li>
          <li>El sitio aún no ha sido auditado por un experto independiente en accesibilidad.</li>
        </ul>
        <h2>Cuéntanos un problema</h2>
        <p>Si algo es difícil de usar, escribe a {mailto(B.email)} e indica qué página y qué ha pasado. Te responderemos y trabajaremos en una solución.</p>
      </>
    ),
  },
}
