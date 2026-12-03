import { supabase } from './supabase.ts'

export async function deleteSubscriberRecords(subscriberId: string, userId: string): Promise<string | null> {
  const { error: detachError } = await supabase
    .from('devices')
    .update({ subscriber_id: null })
    .eq('subscriber_id', subscriberId)
    .eq('user_id', userId)
  if (detachError) return `Could not unassign this subscriber's devices: ${detachError.message}`

  const { error: paymentsError } = await supabase
    .from('payments')
    .delete()
    .eq('subscriber_id', subscriberId)
    .eq('user_id', userId)
  if (paymentsError) {
    return `Devices were unassigned, but payment records could not be deleted: ${paymentsError.message}`
  }

  const { error: subscriberError } = await supabase
    .from('subscribers')
    .delete()
    .eq('id', subscriberId)
    .eq('user_id', userId)
  if (subscriberError) {
    return `Devices were unassigned and payments deleted, but the subscriber could not be deleted: ${subscriberError.message}`
  }
  return null
}
