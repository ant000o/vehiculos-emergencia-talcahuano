
import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, In, Repository } from 'typeorm';

import {
  MAINTENANCE_INTERVAL_KM,
  MAINTENANCE_WARNING_DELTA_KM,
} from '../common/constants';

import { MantencionService } from '../mantencion/mantencion.service';
import { Vehiculo } from './entities/vehiculo.entity';
import { CreateVehiculoDto } from './dto/create-vehiculo.dto';
import { UpdateVehiculoDto } from './dto/update-vehiculo.dto';
import { toPostGIS, fromPostGIS } from '../common/utils/geo.util';
import { EstadoVehiculo } from '../common/enums/estados.enum';
import { NotificacionesGateway } from '../notificaciones/notificaciones.gateway';

@Injectable()
export class VehiculoService {
  constructor(
    @InjectRepository(Vehiculo)
    private readonly repo: Repository<Vehiculo>,
    private readonly notificacionesGateway: NotificacionesGateway,
    private readonly mantencionService: MantencionService,
  ) {}

  // ============================================================
  // CREAR VEHICULO
  // ============================================================

  async create(dto: CreateVehiculoDto) {
    let coordenadas = dto.coordenadas ? toPostGIS(dto.coordenadas as any) : undefined;
    if (!coordenadas && dto.id_compania) {
      try {
        const ciaRes = await this.repo.query(
          `SELECT ubicacion_geo FROM compania WHERE id_compania = $1`,
          [dto.id_compania],
        );
        if (ciaRes && ciaRes.length > 0 && ciaRes[0].ubicacion_geo) {
          coordenadas = ciaRes[0].ubicacion_geo;
        }
      } catch {
        // Ignorar si no se puede obtener la ubicación de la compañía
      }
    }

    const entity = this.repo.create({
      ...dto,
      ...(coordenadas && {
        coordenadas,
      }),
    });

    const saved = await this.repo.save(entity);

    return {
      ...saved,
      coordenadas: fromPostGIS(saved.coordenadas),
    };
  }

  // ============================================================
  // LISTAR VEHICULOS CON FILTROS Y PAGINACION
  // ============================================================

  async findAll(
    opts: {
      estado?: EstadoVehiculo;
      q?: string;
      page?: number;
            limit?: number;
      id_compania?: number;
      ids_extra?: number[];
    } = {},
  ) {
    const { estado, q, page = 1, limit = 50, id_compania, ids_extra } = opts;

    // Evitar páginas y límites inválidos.
    const currentPage = Math.max(1, Math.floor(page));
    const currentLimit = Math.min(
      100,
      Math.max(1, Math.floor(limit)),
    );

    const search = q?.trim();
    const estadoFilter = estado ? { estado_operativo: estado } : {};

    const base: any[] = search
      ? [
          { patente: ILike(`%${search}%`), ...estadoFilter },
          { nomenclatura: ILike(`%${search}%`), ...estadoFilter },
          { marca: ILike(`%${search}%`), ...estadoFilter },
          { modelo: ILike(`%${search}%`), ...estadoFilter },
        ]
      : [{ ...estadoFilter }];

    const where: any[] = [];
    if (id_compania) {
      where.push(...base.map((c) => ({ ...c, id_compania })));
      if (ids_extra && ids_extra.length > 0) {
        where.push(...base.map((c) => ({ ...c, id_vehiculo: In(ids_extra) })));
      }
    } else {
      where.push(...base.filter((c) => Object.keys(c).length > 0));
    }

    const [items, total] = await this.repo.findAndCount({
      where: where.length > 0 ? where : undefined,
      relations: {
        compania: true,
        tipoVehiculo: true,
      },
      skip: (currentPage - 1) * currentLimit,
      take: currentLimit,
      order: {
        id_vehiculo: 'ASC',
      },
    });

    return {
      data: items.map((vehiculo) => ({
        ...vehiculo,
        coordenadas: fromPostGIS(vehiculo.coordenadas),
        proxima_mantencion: Number(vehiculo.kilometraje ?? 0) + 10000,
      })),
      total,
      page: currentPage,
      limit: currentLimit,
      pages: Math.ceil(total / currentLimit),
    };
  }

  // ============================================================
  // OBTENER UN VEHICULO
  // ============================================================

  async findOne(id: number) {
    const item = await this.repo.findOne({
      where: {
        id_vehiculo: id,
      },
      relations: {
        compania: true,
        tipoVehiculo: true,
      },
    });

    if (!item) {
      throw new NotFoundException(
        `Vehiculo con id ${id} no encontrado`,
      );
    }

    return {
      ...item,
      coordenadas: fromPostGIS(item.coordenadas),
      proxima_mantencion: Number(item.kilometraje ?? 0) + 10000,
    };
  }

    // ============================================================
  // VEHICULOS DE LOS DESPACHOS EN QUE PARTICIPA UN USUARIO
  // ============================================================

  async idsVehiculosDeMisDespachos(idUsuario: number): Promise<number[]> {
    if (!idUsuario) return [];
    const filas = await this.repo.query(
      `SELECT DISTINCT d.id_vehiculo
        FROM despacho_emergencia d
        WHERE d.estado_emergencia IN ('en_curso', 'controlada')
          AND (
            EXISTS (SELECT 1 FROM despacho_personal dp
                    WHERE dp.id_despacho = d.id_despacho AND dp.id_usuario = $1)
            OR EXISTS (SELECT 1 FROM despacho_respuesta dr
                        WHERE dr.id_despacho = d.id_despacho AND dr.id_usuario = $1
                          AND dr.decision = 'voy')
          )`,
      [idUsuario],
    );
    return filas.map((f: any) => Number(f.id_vehiculo));
  }
  
  // ============================================================
  // OBTENER DESDE LA VISTA vista_vehiculos
  // ============================================================

  async findVistaVehiculos(idCompania?: number) {
    if (idCompania) {
      return this.repo.query(
        `SELECT * FROM vista_vehiculos WHERE id_compania = $1 ORDER BY id_vehiculo ASC`,
        [idCompania],
      );
    }
    return this.repo.query(`
      SELECT * FROM vista_vehiculos ORDER BY id_vehiculo ASC
    `);
  }

  // ============================================================
  // OBTENER REGISTROS DE OPERATIVIDAD
  // ============================================================

  async findRegistros(id: number) {
    const item = await this.repo.findOne({
      where: {
        id_vehiculo: id,
      },
      relations: {
        registros_operatividad: {
          usuario: true,
        },
      },
    });

    if (!item) {
      throw new NotFoundException(
        `Vehiculo con id ${id} no encontrado`,
      );
    }

    return item.registros_operatividad ?? [];
  }

  // ============================================================
  // OBTENER MANTENCIONES DEL VEHICULO
  // ============================================================

  async findMantenciones(id: number) {
    const item = await this.repo.findOne({
      where: {
        id_vehiculo: id,
      },
      relations: {
        mantenciones: {
          usuarioMecanico: true,
          detalles_articulos: {
            articulo: true,
          },
        },
      },
    });

    if (!item) {
      throw new NotFoundException(
        `Vehiculo con id ${id} no encontrado`,
      );
    }

    return item.mantenciones ?? [];
  }

  // ============================================================
  // ACTUALIZAR VEHICULO
  // ============================================================

  async update(id: number, dto: UpdateVehiculoDto) {
    const item = await this.repo.findOne({
      where: {
        id_vehiculo: id,
      },
    });

    if (!item) {
      throw new NotFoundException(
        `Vehiculo con id ${id} no encontrado`,
      );
    }

    const oldKm = Number(item.kilometraje ?? 0);
    const estadoAnterior = item.estado_operativo;

    // Actualizar los datos del vehículo.
    Object.assign(item, {
      ...dto,
      ...(dto.coordenadas && {
        coordenadas: toPostGIS(dto.coordenadas as any),
      }),
    });

    const saved = await this.repo.save(item);
    const newKm = Number(saved.kilometraje ?? 0);

    // ----------------------------------------------------------
    // 1. MANTENCIONES AUTOMATICAS POR INTERVALO
    // ----------------------------------------------------------

    const intervalo = MAINTENANCE_INTERVAL_KM;

    const kilometrajeValido =
      Number.isFinite(oldKm) &&
      Number.isFinite(newKm) &&
      oldKm >= 0 &&
      newKm >= 0 &&
      newKm > oldKm;

    if (
      kilometrajeValido &&
      Number.isFinite(intervalo) &&
      intervalo > 0
    ) {
      // Primer múltiplo del intervalo superior al kilometraje anterior.
      let siguienteKm =
        (Math.floor(oldKm / intervalo) + 1) * intervalo;

      while (siguienteKm <= newKm) {
        await this.mantencionService.createAutomatica({
          tipo_mantencion: 'correctiva' as any,
          id_vehiculo: id,
          kilometraje: siguienteKm,
          descripcion_falla: `Kilometraje ${siguienteKm} km: mantención automática.`,
          estado_mantencion: 'en_proceso' as any,
          taller_externo: 'Automatico',
        });

        siguienteKm += intervalo;
      }
    }

    // ----------------------------------------------------------
    // 2. ALERTA DE FALLA GRAVE
    // ----------------------------------------------------------

    if (
      saved.estado_operativo ===
        EstadoVehiculo.FUERA_DE_SERVICIO &&
      estadoAnterior !== EstadoVehiculo.FUERA_DE_SERVICIO
    ) {
      this.notificacionesGateway.emitAlertaFallaGrave(
        saved,
        `Vehículo ${saved.patente} acaba de ser reportado Fuera de Servicio.`,
      );
    }

    // ----------------------------------------------------------
    // 3. ALERTA DE MANTENCION PROXIMA
    // ----------------------------------------------------------

    const deltaAviso = MAINTENANCE_WARNING_DELTA_KM;

    if (
      kilometrajeValido &&
      Number.isFinite(intervalo) &&
      intervalo > 0 &&
      Number.isFinite(deltaAviso) &&
      deltaAviso > 0 &&
      deltaAviso < intervalo
    ) {
      // Próximo múltiplo real del intervalo según el kilometraje anterior.
      const proximoUmbral =
        (Math.floor(oldKm / intervalo) + 1) * intervalo;

      const inicioAviso = proximoUmbral - deltaAviso;

      // Emitir solamente al cruzar el inicio de la zona de aviso.
      const entroEnZonaAviso =
        oldKm < inicioAviso &&
        newKm >= inicioAviso &&
        newKm < proximoUmbral;

      if (entroEnZonaAviso) {
        const distanciaRestante = proximoUmbral - newKm;

        const mensaje =
          `El vehículo ${saved.patente} está a ` +
          `${distanciaRestante} km de la próxima mantención programada.`;

        this.notificacionesGateway.emitMantencionProxima(
          saved,
          mensaje,
        );
      }
    }

    return {
      ...saved,
      coordenadas: fromPostGIS(saved.coordenadas),
    };
  }

  // ============================================================
  // ELIMINAR VEHICULO
  // ============================================================

  async remove(id: number) {
    const item = await this.repo.findOne({
      where: {
        id_vehiculo: id,
      },
    });

    if (!item) {
      throw new NotFoundException(
        `Vehiculo con id ${id} no encontrado`,
      );
    }

    return this.repo.remove(item);
  }
}

