import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase-server';
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js';
import { revalidateTag, revalidatePath } from 'next/cache';
import { CACHE_TAGS } from '@/lib/data-service';

// Server-side admin client — bypasses PostgREST schema cache entirely
const supabaseAdmin = createSupabaseAdmin(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(request: NextRequest) {
  try {
    // SECURITY: Authenticate the caller using their JWT session.
    // Never trust a hostId supplied by the client body.
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { propertyId, updatePayload } = await request.json();

    if (!propertyId || !updatePayload) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // SECURITY: Use the authenticated user's id as hostId — never the client-supplied value.
    const hostId = user.id;

    const finalUpdatePayload = { ...updatePayload };
    if (updatePayload.title && !updatePayload.name) {
      finalUpdatePayload.name = updatePayload.title;
    } else if (updatePayload.name && !updatePayload.title) {
      finalUpdatePayload.title = updatePayload.name;
    }

    // The .eq('host_id', hostId) clause ensures a host can only update their OWN property.
    const { data, error } = await supabaseAdmin
      .from('properties')
      .update(finalUpdatePayload)
      .eq('id', propertyId)
      .eq('host_id', hostId)
      .select()
      .single();

    if (error) {
      console.error('API: Error updating property:', error);
      return NextResponse.json({ error: error.message || 'An unexpected error occurred.' }, { status: 500 });
    }

    if (!data) {
      // No rows matched — either property doesn't exist or it belongs to a different host
      return NextResponse.json({ error: 'Property not found or access denied' }, { status: 403 });
    }

    // Sync sub-units (rooms/floors/beds) when total_rooms or property config changes
    // Skip for single-unit property types (Home Stay, Villa, or Entire Resort/Apartment buyout)
    const singleUnitTypes = ['Home Stay', 'Villa'];
    const propertyTier = updatePayload.tier || data?.tier || '';
    const roomTypesList = updatePayload.room_types || data?.room_types || [];
    const isEntireBuyout = (propertyTier === 'Resort' && roomTypesList.includes('Entire Resort')) ||
                           (propertyTier === 'Apartment' && roomTypesList.includes('Entire Apartment'));
    const isSingleUnit = singleUnitTypes.includes(propertyTier) || isEntireBuyout;
    const isTent = propertyTier === 'Tent';
    const isApartment = propertyTier === 'Apartment';
    const isDormitory = propertyTier === 'Dormitory';
    const unitLabel = isTent ? 'Tent' : isApartment ? 'Floor' : isDormitory ? 'Bed' : 'Room';

    if (isSingleUnit) {
      // If changed to single-unit property, clear any residual sub-unit rows
      await supabaseAdmin.from('rooms').delete().eq('property_id', propertyId);
    } else {
      const newTotalRooms = updatePayload.total_rooms || data?.total_rooms || 0;
      const roomTypeCounts: Record<string, number> = updatePayload.room_type_counts || data?.room_type_counts || {};
      const roomTypes: string[] = updatePayload.room_types || data?.room_types || [];
      const roomTypeAmenities = updatePayload.room_type_amenities || data?.room_type_amenities || {};

      const hasDistributedCounts = Object.keys(roomTypeCounts).length > 0 &&
        Object.values(roomTypeCounts).some((v: number) => v > 0);

      if (hasDistributedCounts) {
        // Fully redistribute all rooms/beds by type — delete and recreate
        await supabaseAdmin.from('rooms').delete().eq('property_id', propertyId);

        const roomsToInsert: { property_id: string; name: string; status: string; room_type: string; room_amenities: any }[] = [];
        for (const [roomType, count] of Object.entries(roomTypeCounts)) {
          const amenities = roomTypeAmenities[roomType] || [];
          for (let i = 0; i < count; i++) {
            roomsToInsert.push({
              property_id: propertyId,
              name: count > 1 ? `${roomType} ${i + 1}` : roomType,
              status: 'available',
              room_type: roomType,
              room_amenities: amenities,
            });
          }
        }

        if (roomsToInsert.length > 0) {
          const { error: roomsError } = await supabaseAdmin.from('rooms').insert(roomsToInsert);
          if (roomsError) console.error('API: Error redistributing rooms on update:', roomsError);
        }
      } else if (newTotalRooms > 0) {
        // Fallback: check if existing rooms match new room type
        const { data: existingRooms } = await supabaseAdmin
          .from('rooms')
          .select('id, name, room_type')
          .eq('property_id', propertyId)
          .order('created_at', { ascending: true });

        const existingCount = existingRooms?.length || 0;
        const defaultRoomType = roomTypes.length > 0 ? roomTypes[0] : null;

        // If existing rooms have mismatching room_types (e.g. from previous property type), recreate them
        const hasStaleRooms = existingRooms && existingRooms.some(r => r.room_type && !roomTypes.includes(r.room_type));
        if (hasStaleRooms) {
          await supabaseAdmin.from('rooms').delete().eq('property_id', propertyId);
          const defaultRoomAmenities = defaultRoomType && roomTypeAmenities[defaultRoomType]
            ? roomTypeAmenities[defaultRoomType]
            : [];

          const freshRooms = Array.from({ length: newTotalRooms }).map((_, i) => ({
            property_id: propertyId,
            name: `${unitLabel} ${i + 1}`,
            status: 'available',
            room_type: defaultRoomType,
            room_amenities: defaultRoomAmenities,
          }));

          const { error: roomsError } = await supabaseAdmin.from('rooms').insert(freshRooms);
          if (roomsError) console.error('API: Error resetting rooms on update:', roomsError);
        } else if (newTotalRooms > existingCount) {
          const defaultRoomAmenities = defaultRoomType && roomTypeAmenities[defaultRoomType]
            ? roomTypeAmenities[defaultRoomType]
            : [];

          const roomsToAdd = Array.from({ length: newTotalRooms - existingCount }).map((_, i) => ({
            property_id: propertyId,
            name: `${unitLabel} ${existingCount + i + 1}`,
            status: 'available',
            room_type: defaultRoomType,
            room_amenities: defaultRoomAmenities,
          }));

          const { error: roomsError } = await supabaseAdmin.from('rooms').insert(roomsToAdd);
          if (roomsError) console.error('API: Error syncing rooms on update:', roomsError);
        }
      }
    }

    // Invalidate caches to ensure home page and other lists reflect the update
    revalidateTag(CACHE_TAGS.properties);
    revalidateTag(CACHE_TAGS.host_properties(hostId));
    revalidatePath('/homepage', 'page');
    revalidatePath('/', 'layout');
    revalidatePath('/property-listing/[id]', 'page');

    return NextResponse.json({ data });
  } catch (err) {
    console.error('API: Unexpected error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
