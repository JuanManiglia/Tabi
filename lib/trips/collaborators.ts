export type CollaboratorRole   = 'viewer' | 'editor' | 'admin'
export type CollaboratorStatus = 'pending' | 'accepted'

export interface Collaborator {
  id:             string
  trip_id:        string
  user_id:        string | null
  email:          string | null
  role:           CollaboratorRole
  status:         CollaboratorStatus
  invite_token:   string
  invite_expires: string
  invited_at:     string
  accepted_at:    string | null
  display_name:   string | null
  avatar_url:     string | null
}
