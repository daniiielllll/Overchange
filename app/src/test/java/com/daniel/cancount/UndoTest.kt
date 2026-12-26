package com.daniel.cancount

import com.daniel.cancount.calc.bury
import com.daniel.cancount.calc.planUndo
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test

class UndoTest {
  private fun e(id: String, can: String = id, cost: Double = 0.0) = JSONObject().put("id", id).put("canInstanceId", can).put("cost", cost)

  @Test fun removesOnlyTheMatchingId() {
    val plan = planUndo(listOf(e("a", cost = 5.0), e("b", cost = 5.0)), "b", 9)!!
    assertEquals("b", plan.gone.getString("id"))
    assertNull(plan.heir)
  }

  @Test fun alreadyGoneOrBlankIdDoesNothing() {
    assertNull(planUndo(listOf(e("a")), "zz", 9))
    assertNull(planUndo(listOf(JSONObject()), "", 9))
  }

  @Test fun costMovesToTheRemainingPart() {
    val plan = planUndo(listOf(e("a", cost = 7.0), e("b", can = "a").put("finish", 1)), "a", 9)!!
    assertEquals(7.0, plan.heir!!.getDouble("cost"), 0.0)
    assertFalse(plan.heir!!.has("finish"))
  }

  @Test fun tombstoneIsAddedOnceWithoutThePhoto() {
    val gone = e("a").put("photo", "file:///x.jpg")
    val out = bury(JSONArray().put(e("a")).put(e("c")), gone, 9)
    assertEquals(2, out.length())
    assertEquals("", out.getJSONObject(1).getString("photo"))
    assertEquals(9L, out.getJSONObject(1).getLong("deletedAt"))
    assertEquals("file:///x.jpg", gone.getString("photo"))
  }
}
