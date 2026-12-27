import {
  ProjectDetailRow,
  ProjectUser,
} from '../repositories/company-project-repository';
import { ProjectRole } from './projectConstants';
import { ProjectRoleSource } from './projectRoles';
import { readProjectSettings } from './readProjectSettings';
import { toDay } from './toDay';

/** Um projeto aberto, como vai para o ecrã. */
export function projectView(
  row: ProjectDetailRow,
  role: ProjectRole,
  roleSource: ProjectRoleSource,
  ownerId: string,
  owner: ProjectUser | null,
) {
  // Os que podem ser responsáveis: os membros e o dono (admin mesmo fora da lista)
  const people = row.members.map((member) => member.user);
  if (owner && !people.some((user) => user.id === owner.id)) people.push(owner);
  return {
    id: row.id,
    companyId: row.companyId,
    name: row.name,
    identifier: row.identifier,
    description: row.description,
    color: row.color,
    archivedAt: row.archivedAt,
    createdAt: row.createdAt,
    software: row.software,
    settings: readProjectSettings(row.settings),
    role,
    roleSource,
    ownerId,
    people: people.sort((a, b) => a.fullName.localeCompare(b.fullName)),
    pinned: row.pins.length > 0,
    states: row.states.map((state) => ({
      id: state.id,
      name: state.name,
      group: state.group,
      color: state.color,
      position: state.position,
      phase: state.phase,
    })),
    modules: row.modules.map((module) => ({
      id: module.id,
      name: module.name,
      description: module.description,
      position: module.position,
    })),
    cycles: row.cycles.map((cycle) => ({
      id: cycle.id,
      name: cycle.name,
      startDate: toDay(cycle.startDate),
      endDate: toDay(cycle.endDate),
    })),
    members: row.members.map((member) => ({
      id: member.id,
      userId: member.userId,
      role: member.role,
      user: member.user,
    })),
  };
}
