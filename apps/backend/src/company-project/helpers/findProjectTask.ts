import { NotFoundException } from '@nestjs/common';
import { assertProjectAccess } from './assertProjectAccess';
import { ProjectDeps } from './projectDeps';
import { taskKey } from './taskKey';
import { taskView } from './taskView';

/** Uma tarefa com a descrição, as sub-tarefas, as relações, os links, os comentários e o histórico. */
export async function findProjectTask(
  userId: string,
  companyId: string,
  projectId: string,
  taskId: string,
  deps: ProjectDeps,
) {
  const { project, role } = await assertProjectAccess(
    userId,
    companyId,
    projectId,
    'view',
    deps.companyRepository,
    deps.projectRepository,
  );
  const task = await deps.taskRepository.findTaskDetail(taskId);
  if (!task || task.projectId !== projectId)
    throw new NotFoundException('Esta tarefa já não existe');

  const userIds = [
    ...new Set(
      task.activity
        .map((item) => item.userId)
        .filter((id): id is string => !!id),
    ),
  ];
  const users = new Map(
    (await deps.taskRepository.findUsers(userIds)).map((user) => [
      user.id,
      user,
    ]),
  );
  const related = (other: (typeof task.relations)[number]['to']) => ({
    id: other.id,
    projectId: other.projectId,
    key: taskKey(other.project.identifier, other.number),
    title: other.title,
    state: other.state,
  });

  return {
    ...taskView(task, project.identifier),
    description: task.description,
    role,
    createdBy: task.createdBy,
    cycle: task.cycle,
    parent: task.parent
      ? {
          id: task.parent.id,
          key: taskKey(project.identifier, task.parent.number),
          title: task.parent.title,
        }
      : null,
    children: task.children.map((child) => ({
      id: child.id,
      key: taskKey(project.identifier, child.number),
      title: child.title,
      state: child.state,
    })),
    comments: task.comments.map((comment) => ({
      id: comment.id,
      body: comment.body,
      author: comment.author,
      user: comment.user,
      createdAt: comment.createdAt,
      updatedAt: comment.updatedAt,
    })),
    links: task.links.map((link) => ({
      id: link.id,
      title: link.title,
      url: link.url,
      createdAt: link.createdAt,
    })),
    relations: [
      ...task.relations.map((relation) => ({
        id: relation.id,
        kind: relation.kind,
        direction: 'from' as const,
        task: related(relation.to),
      })),
      ...task.relatedTo.map((relation) => ({
        id: relation.id,
        kind: relation.kind,
        direction: 'to' as const,
        task: related(relation.from),
      })),
    ],
    activity: task.activity.map((item) => ({
      id: item.id,
      actor: item.actor,
      kind: item.kind,
      data: item.data,
      createdAt: item.createdAt,
      user: item.userId ? (users.get(item.userId) ?? null) : null,
    })),
  };
}
