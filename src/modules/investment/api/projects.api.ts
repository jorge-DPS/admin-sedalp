import api from '@/services/api'
import type { DataResponse, PaginatedResponse } from '@/shared/api/types'
import type { Project, ProjectFilters, ProjectPayload } from '../types/project.types'

const projectsUrl = '/admin/investment/projects'

export const projectsApi = {
  async list(params: ProjectFilters, signal?: AbortSignal): Promise<PaginatedResponse<Project>> {
    return (await api.get<PaginatedResponse<Project>>(projectsUrl, { params, signal })).data
  },
  async show(id: number, signal?: AbortSignal): Promise<Project> {
    return (await api.get<DataResponse<Project>>(projectsUrl + '/' + id, { signal })).data.data
  },
  async create(payload: ProjectPayload): Promise<Project> {
    return (await api.post<DataResponse<Project>>(projectsUrl, payload)).data.data
  },
  async update(id: number, payload: Partial<ProjectPayload>): Promise<Project> {
    return (await api.patch<DataResponse<Project>>(projectsUrl + '/' + id, payload)).data.data
  },
  async remove(id: number): Promise<void> {
    await api.delete(projectsUrl + '/' + id)
  },
  async setPublication(id: number, is_published: boolean): Promise<Project> {
    const { data } = await api.put<DataResponse<Project>>(projectsUrl + '/' + id + '/publication', {
      is_published,
    })
    return data.data
  },
}
