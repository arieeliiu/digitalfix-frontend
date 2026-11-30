import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, defer } from 'rxjs';
import { environment } from '../../environments/environment';

export interface RespuestaAcceso {
  mensaje: string;
}

export interface EventoHistorial {
  eventId: string;
  tipo: string;
  ordenId: number;
  accion: string;
  estadoAnterior: string | null;
  estadoNuevo: string | null;
  actorId: string;
  actorRoles: string | null;
  fecha: string;
  recibidoEn: string;
  correlationId: string;
  kafkaTopico: string | null;
  kafkaParticion: number | null;
  kafkaOffset: number | null;
}

export interface ServicioCatalogo {
  id: number;
  nombre: string;
  descripcion: string | null;
  tarifa: number;
}

export interface TecnicoCatalogo {
  id: string;
  nombre: string;
  email: string;
}

export interface RepuestoCatalogo {
  id: number;
  nombre: string;
  descripcion: string | null;
  stock: number;
}

export interface ServicioCatalogoRequest {
  nombre: string;
  descripcion: string | null;
  tarifa: number;
}

export interface RepuestoCatalogoRequest {
  nombre: string;
  descripcion: string;
  stock: number;
}

export interface NuevaOrden {
  servicioId: number;
  descripcion: string;
  direccion: string;
  emailContacto?: string | null;
}

export interface ContactosOrden {
  emailContacto?: string | null;
  emailTecnico?: string | null;
}

export interface RepuestoOrden {
  repuestoId: number;
  cantidad: number;
}

export type EstadoOrden =
  | 'CREADA'
  | 'ASIGNADA'
  | 'EN_DESPLAZAMIENTO'
  | 'EN_EJECUCION'
  | 'CERRADA'
  | 'CANCELADA';

export interface ActualizarRepuestosOrden {
  anteriores: RepuestoOrden[];
  nuevos: RepuestoOrden[];
}

export interface CambioEstado {
  status: EstadoOrden;
  tecnicoId?: string;
  emailTecnico?: string | null;
  repuestos?: RepuestoOrden[];
}

export interface OrdenTrabajo extends NuevaOrden {
  id: number;
  solicitanteId: string;
  estado: EstadoOrden;
  fechaCreacion: string;
  tecnicoId?: string | null;
  emailTecnico?: string | null;
  actualizadoPor?: string | null;
  fechaActualizacion?: string | null;
  repuestos?: RepuestoOrden[] | null;
}

@Injectable({ providedIn: 'root' })
export class ServicioApi {

  private readonly http = inject(HttpClient);

  estaConfigurada(): boolean {
    try {
      this.baseUrl();
      return true;
    } catch {
      return false;
    }
  }

  consultarPerfil(): Observable<RespuestaAcceso> {
    return defer(() =>
      this.http.get<RespuestaAcceso>(
        `${this.baseUrl()}/api/perfil`
      )
    );
  }

  // Consulta el historial por HTTP a través del backend.
  consultarHistorial(id: number): Observable<EventoHistorial[]> {
    return defer(() => this.http.get<EventoHistorial[]>(`${this.baseUrl()}/api/workorders/${id}/history`));
  }

  listarServicios(): Observable<ServicioCatalogo[]> {
    return defer(() =>
      this.http.get<ServicioCatalogo[]>(
        `${this.baseUrl()}/api/catalog/services`
      )
    );
  }

  listarTecnicos(): Observable<TecnicoCatalogo[]> {
    return defer(() => this.http.get<TecnicoCatalogo[]>(`${this.baseUrl()}/api/catalog/technicians`));
  }

  listarRepuestos(): Observable<RepuestoCatalogo[]> {
    return defer(() =>
      this.http.get<RepuestoCatalogo[]>(`${this.baseUrl()}/api/catalog/spare-parts`)
    );
  }

  crearServicio(datos: ServicioCatalogoRequest): Observable<ServicioCatalogo> {
    const { nombre, descripcion, tarifa } = datos;
    return defer(() => this.http.post<ServicioCatalogo>(
      `${this.baseUrl()}/api/catalog/services`, { nombre, descripcion, tarifa }
    ));
  }

  actualizarServicio(id: number, datos: ServicioCatalogoRequest): Observable<ServicioCatalogo> {
    const { nombre, descripcion, tarifa } = datos;
    return defer(() => this.http.put<ServicioCatalogo>(
      `${this.baseUrl()}/api/catalog/services/${id}`, { nombre, descripcion, tarifa }
    ));
  }

  eliminarServicio(id: number): Observable<void> {
    return defer(() => this.http.delete<void>(`${this.baseUrl()}/api/catalog/services/${id}`));
  }

  crearRepuesto(datos: RepuestoCatalogoRequest): Observable<RepuestoCatalogo> {
    const { nombre, descripcion, stock } = datos;
    return defer(() => this.http.post<RepuestoCatalogo>(
      `${this.baseUrl()}/api/catalog/spare-parts`, { nombre, descripcion, stock }
    ));
  }

  actualizarRepuesto(id: number, datos: RepuestoCatalogoRequest): Observable<RepuestoCatalogo> {
    const { nombre, descripcion, stock } = datos;
    return defer(() => this.http.put<RepuestoCatalogo>(
      `${this.baseUrl()}/api/catalog/spare-parts/${id}`, { nombre, descripcion, stock }
    ));
  }

  eliminarRepuesto(id: number): Observable<void> {
    return defer(() => this.http.delete<void>(`${this.baseUrl()}/api/catalog/spare-parts/${id}`));
  }

  listarOrdenes(): Observable<OrdenTrabajo[]> {
    return defer(() =>
      this.http.get<OrdenTrabajo[]>(
        `${this.baseUrl()}/api/workorders`
      )
    );
  }

  consultarOrden(id: number): Observable<OrdenTrabajo> {
    return defer(() =>
      this.http.get<OrdenTrabajo>(
        `${this.baseUrl()}/api/workorders/${id}`
      )
    );
  }

  crearOrden(orden: NuevaOrden): Observable<OrdenTrabajo> {
    const { servicioId, descripcion, direccion, emailContacto } = orden;

    return defer(() =>
      this.http.post<OrdenTrabajo>(
        `${this.baseUrl()}/api/workorders`,
        {
          servicioId,
          descripcion,
          direccion,
          ...(emailContacto !== undefined ? { emailContacto } : {}),
        }
      )
    );
  }

  actualizarOrden(
    id: number,
    orden: NuevaOrden
  ): Observable<OrdenTrabajo> {

    const { servicioId, descripcion, direccion } = orden;

    return defer(() =>
      this.http.put<OrdenTrabajo>(
        `${this.baseUrl()}/api/workorders/${id}`,
        {
          servicioId,
          descripcion,
          direccion,
        }
      )
    );
  }

  cambiarEstadoOrden(
    id: number,
    cambio: CambioEstado
  ): Observable<OrdenTrabajo> {

    const {
      status,
      tecnicoId,
      emailTecnico,
      repuestos,
    } = cambio;

    return defer(() =>
      this.http.put<OrdenTrabajo>(
        `${this.baseUrl()}/api/workorders/${id}/status`,
        {
          status,
          tecnicoId,
          ...(emailTecnico !== undefined ? { emailTecnico } : {}),
          repuestos,
        }
      )
    );
  }

  actualizarRepuestosOrden(id: number, datos: ActualizarRepuestosOrden): Observable<OrdenTrabajo> {
    return defer(() => this.http.put<OrdenTrabajo>(
      `${this.baseUrl()}/api/workorders/${id}/repuestos`, datos
    ));
  }

  actualizarContactos(id: number, contactos: ContactosOrden): Observable<OrdenTrabajo> {
    const { emailContacto, emailTecnico } = contactos;
    return defer(() => this.http.patch<OrdenTrabajo>(
      `${this.baseUrl()}/api/workorders/${id}/contactos`, {
        ...(emailContacto !== undefined ? { emailContacto } : {}),
        ...(emailTecnico !== undefined ? { emailTecnico } : {}),
      }
    ));
  }

  eliminarOrden(id: number): Observable<void> {
    return defer(() =>
      this.http.delete<void>(
        `${this.baseUrl()}/api/workorders/${id}`
      )
    );
  }

  private baseUrl(): string {

    const baseUrl = environment.apiGatewayUrl
      .trim()
      .replace(/\/+$/, '');

    if (!baseUrl || baseUrl.includes('<')) {
      throw new Error('Falta configurar apiGatewayUrl.');
    }

    const url = new URL(baseUrl);

    // En desarrollo local el proxy de Angular sirve la API en el mismo origen por HTTP.
    const local = url.protocol === 'http:'
      && (url.hostname === 'localhost' || url.hostname === '127.0.0.1');

    if (
      (url.protocol !== 'https:' && !local)
      || url.search
      || url.hash
      || url.username
      || url.password
    ) {
      throw new Error(
        'apiGatewayUrl debe ser HTTPS (o HTTP en localhost) sin parámetros ni credenciales.'
      );
    }

    return baseUrl;
  }
}
